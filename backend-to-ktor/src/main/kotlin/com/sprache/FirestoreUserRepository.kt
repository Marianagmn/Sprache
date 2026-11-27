package com.sprache

import com.google.cloud.NoCredentials
import com.google.cloud.firestore.DocumentReference
import com.google.cloud.firestore.Firestore
import com.google.cloud.firestore.FirestoreOptions
import com.google.cloud.firestore.QuerySnapshot
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.concurrent.ExecutionException
import java.util.UUID

/** Firestore-backed MVC model/repository. Credentials are obtained from ADC, never bundled in the app. */
class FirestoreUserRepository(
    private val firestore: Firestore,
    private val collectionName: String = "users",
) : UserRepository {
    override val name = "firestore"

    /** Comprueba al arrancar que hay credenciales y permisos: mejor fallar aquí que en el primer registro. */
    override fun initialize() {
        try {
            firestore.collection(collectionName).limit(1).get().get()
        } catch (error: Exception) {
            val reason = generateSequence<Throwable>(error) { it.cause }.last().message?.lineSequence()?.firstOrNull().orEmpty()
            val hint = when {
                "does not exist" in reason || "NOT_FOUND" in reason ->
                    "La base de datos no existe en ese proyecto: créala en Firebase → Firestore Database con el ID «(default)»."
                "PERMISSION_DENIED" in reason || "UNAUTHENTICATED" in reason || "credentials" in reason.lowercase() ->
                    "Faltan credenciales o permisos: define GOOGLE_APPLICATION_CREDENTIALS (cuenta de servicio con rol Cloud Datastore User) o usa FIRESTORE_EMULATOR_HOST."
                else -> "Revisa FIREBASE_PROJECT_ID, la red y las credenciales (GOOGLE_APPLICATION_CREDENTIALS o FIRESTORE_EMULATOR_HOST)."
            }
            throw IllegalStateException("No se pudo conectar con Firestore. $hint\nMotivo de Google: $reason", error)
        }
    }

    override fun findByEmail(email: String): UserRecord? {
        val snapshot = userDocument(email).get().get()
        if (!snapshot.exists()) return null
        val sessions = snapshot.reference.collection(SESSIONS_COLLECTION)
            .whereEqualTo("generation", snapshot.getString("sessionGeneration"))
            .get().get()
        return snapshot.toUserRecord(sessions)
    }

    override fun create(email: String, passwordHash: String, user: JsonObject) {
        val reference = userDocument(email)
        try {
            firestore.runTransaction { transaction ->
                val existing = transaction.get(reference).get()
                if (existing.exists()) {
                    throw ApiException(
                        io.ktor.http.HttpStatusCode.Conflict,
                        "EMAIL_EXISTS",
                        "Ya existe una cuenta con ese correo.",
                    )
                }
                val generation = UUID.randomUUID().toString()
                transaction.create(reference, userFields(email, passwordHash, user, version = 0, generation = generation))
                appendSessions(transaction, reference, generation, user.arrayOrEmpty("sessions"), startOrdinal = 0)
                Unit
            }.get()
        } catch (error: ExecutionException) {
            throw error.cause ?: error
        }
    }

    override fun update(email: String, transform: (JsonObject) -> JsonObject): JsonObject {
        val reference = userDocument(email)
        return try {
            firestore.runTransaction { transaction ->
                val snapshot = transaction.get(reference).get()
                val currentGeneration = snapshot.getString("sessionGeneration")
                val sessionsSnapshot = transaction.get(
                    reference.collection(SESSIONS_COLLECTION).whereEqualTo("generation", currentGeneration),
                ).get()
                val current = snapshot.toUserRecordOrUnauthorized(sessionsSnapshot)
                val updated = transform(current.user)
                val nextVersion = current.version + 1
                val updatedWithVersion = JsonObject(updated + ("version" to JsonPrimitive(nextVersion)))
                val generation = persistUserAndSessions(transaction, reference, current, updatedWithVersion, nextVersion)
                transaction.set(reference, userFields(email, current.passwordHash, updatedWithVersion, nextVersion, generation))
                updatedWithVersion
            }.get()
        } catch (error: ExecutionException) {
            throw error.cause ?: error
        }
    }

    override fun getOrCreateIdempotentResponse(
        idempotencyKey: String,
        userEmail: String,
        lessonId: String,
        requestHash: String,
        computeMutation: (JsonObject) -> IdempotentUserMutation,
    ): String {
        val userReference = userDocument(userEmail)
        val completionReference = userReference.collection("lessonCompletions").document(stableId(idempotencyKey))
        return try {
            firestore.runTransaction { transaction ->
                // Firestore requires all reads to happen before any writes in a transaction.
                val userSnapshot = transaction.get(userReference).get()
                val completionSnapshot = transaction.get(completionReference).get()
                val generation = userSnapshot.getString("sessionGeneration")
                val sessionsSnapshot = transaction.get(
                    userReference.collection(SESSIONS_COLLECTION).whereEqualTo("generation", generation),
                ).get()
                val current = userSnapshot.toUserRecordOrUnauthorized(sessionsSnapshot)

                if (completionSnapshot.exists()) {
                    val isSameRequest = completionSnapshot.getString("idempotencyKey") == idempotencyKey &&
                        completionSnapshot.getString("userEmail") == userEmail &&
                        completionSnapshot.getString("lessonId") == lessonId &&
                        completionSnapshot.getString("requestHash") == requestHash
                    if (!isSameRequest) {
                        throw ApiException(
                            io.ktor.http.HttpStatusCode.Conflict,
                            "IDEMPOTENCY_KEY_REUSED",
                            "La clave de idempotencia ya se utilizó para otra solicitud.",
                        )
                    }
                    return@runTransaction completionSnapshot.getString("responseJson")
                        ?: error("Firestore completion record is missing responseJson.")
                }

                val mutation = computeMutation(current.user)
                val nextVersion = current.version + 1
                val userWithVersion = JsonObject(mutation.updatedUser + ("version" to JsonPrimitive(nextVersion)))
                val nextGeneration = persistUserAndSessions(transaction, userReference, current, userWithVersion, nextVersion)

                transaction.set(userReference, userFields(userEmail, current.passwordHash, userWithVersion, nextVersion, nextGeneration))
                transaction.create(completionReference, mapOf(
                    "idempotencyKey" to idempotencyKey,
                    "userEmail" to userEmail,
                    "lessonId" to lessonId,
                    "requestHash" to requestHash,
                    "responseJson" to mutation.responseJson,
                ))
                mutation.responseJson
            }.get()
        } catch (error: ExecutionException) {
            throw error.cause ?: error
        }
    }

    override fun delete(email: String): Boolean {
        val reference = userDocument(email)
        if (!reference.get().get().exists()) return false
        // Borra el documento y sus subcolecciones (sessions, lessonCompletions).
        firestore.recursiveDelete(reference).get()
        return true
    }

    override fun updatePassword(email: String, newPasswordHash: String): Boolean {
        val reference = userDocument(email)
        if (!reference.get().get().exists()) return false
        reference.update("passwordHash", newPasswordHash).get()
        return true
    }

    override fun close() {
        firestore.close()
    }

    private fun userDocument(email: String): DocumentReference =
        firestore.collection(collectionName).document(stableId(email.lowercase()))

    private fun persistUserAndSessions(
        transaction: com.google.cloud.firestore.Transaction,
        userReference: DocumentReference,
        current: UserRecord,
        updatedUser: JsonObject,
        nextVersion: Long,
    ): String {
        val previousSessions = current.user.arrayOrEmpty("sessions")
        val nextSessions = updatedUser.arrayOrEmpty("sessions")
        val keepsPrefix = nextSessions.size >= previousSessions.size &&
            previousSessions.indices.all { index -> previousSessions[index] == nextSessions[index] }
        val generation = if (keepsPrefix) {
            // Appending sessions writes only the new documents; reset/rewrite starts a new generation.
            userGeneration(current)
        } else {
            UUID.randomUUID().toString()
        }
        val sessionsToWrite = if (keepsPrefix) nextSessions.drop(previousSessions.size) else nextSessions
        val startOrdinal = if (keepsPrefix) previousSessions.size else 0
        appendSessions(transaction, userReference, generation, sessionsToWrite, startOrdinal)
        ensureWithinFirestoreDocumentLimit(current.email, current.passwordHash, userWithoutSessions(updatedUser))
        return generation
    }

    private fun appendSessions(
        transaction: com.google.cloud.firestore.Transaction,
        userReference: DocumentReference,
        generation: String,
        sessions: List<kotlinx.serialization.json.JsonObject>,
        startOrdinal: Int,
    ) {
        sessions.forEachIndexed { index, session ->
            val sessionId = session.stringOrNull("id") ?: stableId("$generation:${startOrdinal + index}:${session}")
            transaction.create(
                userReference.collection(SESSIONS_COLLECTION).document(stableId(sessionId)),
                mapOf(
                    "generation" to generation,
                    "ordinal" to (startOrdinal + index),
                    "sessionJson" to apiJson.encodeToString(JsonObject.serializer(), session),
                ),
            )
        }
    }

    private fun userGeneration(record: UserRecord): String = record.sessionGeneration
        ?: UUID.randomUUID().toString()

    private fun userWithoutSessions(user: JsonObject): JsonObject = JsonObject(user - "sessions" - "version")

    private fun stableId(value: String): String = MessageDigest.getInstance("SHA-256")
        .digest(value.toByteArray(StandardCharsets.UTF_8))
        .joinToString("") { byte -> "%02x".format(byte) }

    private fun userFields(
        email: String,
        passwordHash: String,
        user: JsonObject,
        version: Long,
        generation: String,
    ): Map<String, Any> = mapOf(
        "email" to email,
        "passwordHash" to passwordHash,
        "userJson" to apiJson.encodeToString(JsonObject.serializer(), userWithoutSessions(user)),
        "version" to version,
        "sessionGeneration" to generation,
    )

    private fun ensureWithinFirestoreDocumentLimit(email: String, passwordHash: String, user: JsonObject) {
        val serialized = apiJson.encodeToString(JsonObject.serializer(), user)
        // Firestore documents are limited to 1 MiB; reserve space for field names and metadata.
        val estimatedBytes = serialized.toByteArray(StandardCharsets.UTF_8).size +
            email.toByteArray(StandardCharsets.UTF_8).size +
            passwordHash.toByteArray(StandardCharsets.UTF_8).size + 1024
        if (estimatedBytes >= MAX_DOCUMENT_BYTES) {
            throw ApiException(
                io.ktor.http.HttpStatusCode.PayloadTooLarge,
                "USER_DATA_LIMIT",
                "El historial de la cuenta alcanzó el límite del documento. Archive o separe las sesiones antes de continuar.",
            )
        }
    }

    private fun com.google.cloud.firestore.DocumentSnapshot.toUserRecord(sessionsSnapshot: QuerySnapshot): UserRecord {
        val email = getString("email") ?: error("Firestore user document is missing email.")
        val passwordHash = getString("passwordHash") ?: error("Firestore user document is missing passwordHash.")
        val serializedUser = getString("userJson") ?: error("Firestore user document is missing userJson.")
        val sessions = sessionsSnapshot.documents
            .sortedBy { it.getLong("ordinal") ?: Long.MAX_VALUE }
            .mapNotNull { it.getString("sessionJson") }
            .map { apiJson.decodeFromString(JsonObject.serializer(), it) }
        val user = apiJson.decodeFromString(JsonObject.serializer(), serializedUser)
        return UserRecord(
            email = email,
            passwordHash = passwordHash,
            user = JsonObject(user + mapOf(
                "sessions" to JsonArray(sessions),
            )),
            version = getLong("version") ?: 0,
            sessionGeneration = getString("sessionGeneration"),
        )
    }

    private fun com.google.cloud.firestore.DocumentSnapshot.toUserRecordOrUnauthorized(sessionsSnapshot: QuerySnapshot): UserRecord =
        if (exists()) toUserRecord(sessionsSnapshot) else throw ApiException(
            io.ktor.http.HttpStatusCode.Unauthorized,
            "UNAUTHORIZED",
            "La sesión ya no es válida.",
        )

    companion object {
        private const val MAX_DOCUMENT_BYTES = 900 * 1024
        private const val SESSIONS_COLLECTION = "sessions"

        fun connect(projectId: String, emulatorHost: String? = null, databaseId: String? = null): FirestoreUserRepository {
            val builder = FirestoreOptions.newBuilder().setProjectId(projectId)
            if (!databaseId.isNullOrBlank()) builder.setDatabaseId(databaseId)
            if (!emulatorHost.isNullOrBlank()) {
                builder.setEmulatorHost(emulatorHost)
                builder.setCredentials(NoCredentials.getInstance())
            }
            return FirestoreUserRepository(builder.build().service)
        }
    }
}

private fun JsonObject.arrayOrEmpty(key: String): List<JsonObject> =
    (this[key] as? JsonArray)?.mapNotNull { it as? JsonObject } ?: emptyList()

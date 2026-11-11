package com.sprache

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class UserAccountServiceTest {
    private fun createServices(): Pair<InMemoryUserRepository, UserAccountService> {
        val repository = InMemoryUserRepository()
        val service = UserAccountService(
            repository,
            TokenService("unit-test-secret-that-is-long-enough-123456", "sprache-test", 3600),
        )
        return repository to service
    }

    @Test
    fun `registro normaliza correo y persiste cuenta`() {
        val (repository, accountService) = createServices()
        val registered = accountService.register(
            name = "  Ada  ",
            email = " ADA@example.com ",
            password = "Passwort123",
            level = "A1",
            dailyGoalMinutes = 10,
            motivation = "Estudios",
            timezone = "UTC",
            placementAssessment = null,
        )

        assertEquals("ada@example.com", registered.user["email"]?.let { (it as JsonPrimitive).content })
        assertNotNull(registered.token)
        assertNotNull(repository.findByEmail("ada@example.com"))
    }

    @Test
    fun `login valida contraseña y emite token`() {
        val (repository, accountService) = createServices()
        accountService.register("Ada", "ada@example.com", "Passwort123", "A1", 10, null, null, null)
        val loggedIn = accountService.login("ADA@example.com", "Passwort123")

        assertEquals("ada@example.com", (loggedIn.user["email"] as JsonPrimitive).content)
        assertTrue(loggedIn.token.isNotBlank())
    }

    @Test
    fun `finalizacion idempotente repite respuesta sin mutar el usuario`() {
        val (repository, _) = createServices()
        repository.create("ada@example.com", "hash", buildJsonObject {
            put("email", JsonPrimitive("ada@example.com"))
            put("sessions", kotlinx.serialization.json.JsonArray(emptyList()))
        })
        var mutations = 0
        val compute = { user: JsonObject ->
            mutations += 1
            IdempotentUserMutation(
                updatedUser = JsonObject(user + ("sessions" to kotlinx.serialization.json.JsonArray(listOf(JsonPrimitive("one"))))),
                responseJson = "{\"ok\":true}",
            )
        }

        val first = repository.getOrCreateIdempotentResponse("completion-1", "ada@example.com", "lesson-1", "hash-1", compute)
        val replay = repository.getOrCreateIdempotentResponse("completion-1", "ada@example.com", "lesson-1", "hash-1", compute)

        assertEquals(first, replay)
        assertEquals(1, mutations)
        assertEquals(1, (repository.findByEmail("ada@example.com")!!.user["sessions"] as kotlinx.serialization.json.JsonArray).size)
    }
}

private class InMemoryUserRepository : UserRepository {
    private val users = linkedMapOf<String, UserRecord>()
    private val completions = linkedMapOf<String, Triple<String, String, Pair<String, String>>>()

    override fun initialize() = Unit

    override fun findByEmail(email: String): UserRecord? = users[email]

    override fun create(email: String, passwordHash: String, user: JsonObject) {
        if (email in users) throw ApiException(io.ktor.http.HttpStatusCode.Conflict, "EMAIL_EXISTS", "Ya existe una cuenta con ese correo.")
        users[email] = UserRecord(email, passwordHash, user)
    }

    override fun update(email: String, transform: (JsonObject) -> JsonObject): JsonObject {
        val current = users[email] ?: throw ApiException(io.ktor.http.HttpStatusCode.Unauthorized, "UNAUTHORIZED", "No existe.")
        val updated = transform(current.user)
        users[email] = current.copy(user = updated, version = current.version + 1)
        return updated
    }

    override fun delete(email: String): Boolean {
        completions.entries.removeIf { it.value.first == email }
        return users.remove(email) != null
    }

    override fun updatePassword(email: String, newPasswordHash: String): Boolean {
        val current = users[email] ?: return false
        users[email] = current.copy(passwordHash = newPasswordHash, version = current.version + 1)
        return true
    }

    override fun getOrCreateIdempotentResponse(
        idempotencyKey: String,
        userEmail: String,
        lessonId: String,
        requestHash: String,
        computeMutation: (JsonObject) -> IdempotentUserMutation,
    ): String {
        val existing = completions[idempotencyKey]
        if (existing != null) {
            if (existing.first != userEmail || existing.second != lessonId || existing.third.first != requestHash) {
                throw ApiException(io.ktor.http.HttpStatusCode.Conflict, "IDEMPOTENCY_KEY_REUSED", "Clave repetida.")
            }
            return existing.third.second
        }
        val current = users[userEmail] ?: throw ApiException(io.ktor.http.HttpStatusCode.Unauthorized, "UNAUTHORIZED", "No existe.")
        val mutation = computeMutation(current.user)
        users[userEmail] = current.copy(user = mutation.updatedUser, version = current.version + 1)
        completions[idempotencyKey] = Triple(userEmail, lessonId, requestHash to mutation.responseJson)
        return mutation.responseJson
    }
}

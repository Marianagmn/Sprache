package com.sprache

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.sql.Connection
import java.sql.DriverManager
import java.sql.SQLException

class UserDatabase(
    private val jdbcUrl: String,
    private val username: String,
    private val password: String,
) : UserRepository {
    private val lock = Any()

    override val name = "h2"

    /** Todas las cuentas guardadas; solo se usa para migrarlas a otro almacén. */
    fun allRecords(): List<UserRecord> = synchronized(lock) {
        connection().use { connection ->
            connection.prepareStatement("SELECT email FROM users ORDER BY email").use { statement ->
                statement.executeQuery().use { result ->
                    generateSequence { if (result.next()) result.getString("email") else null }.toList()
                }
            }.mapNotNull { email -> connection.readUser(email) }
        }
    }

    override fun initialize() {
        DriverManager.getConnection(jdbcUrl, username, password).use { connection ->
            connection.createStatement().use { statement ->
                statement.executeUpdate(
                    """
                    CREATE TABLE IF NOT EXISTS users (
                        email VARCHAR(254) PRIMARY KEY,
                        password_hash VARCHAR(100) NOT NULL,
                        user_json CLOB NOT NULL,
                        version BIGINT NOT NULL DEFAULT 0
                    )
                    """.trimIndent(),
                )
                statement.executeUpdate(
                    """
                    CREATE TABLE IF NOT EXISTS lesson_completions (
                        idempotency_key VARCHAR(128) PRIMARY KEY,
                        user_email VARCHAR(254) NOT NULL,
                        lesson_id VARCHAR(128) NOT NULL,
                        completed_at TIMESTAMP NOT NULL,
                        response_json CLOB NOT NULL,
                        request_hash VARCHAR(64),
                        FOREIGN KEY (user_email) REFERENCES users(email) ON DELETE CASCADE
                    )
                    """.trimIndent(),
                )
                statement.executeUpdate(
                    "ALTER TABLE lesson_completions ADD COLUMN IF NOT EXISTS request_hash VARCHAR(64)",
                )
                statement.executeUpdate(
                    "ALTER TABLE users ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0",
                )
            }
        }
    }

    override fun findByEmail(email: String): UserRecord? = synchronized(lock) {
        connection().use { connection -> connection.readUser(email) }
    }

    override fun create(email: String, passwordHash: String, user: JsonObject): Unit = synchronized(lock) {
        connection().use { connection ->
            connection.prepareStatement(
                "INSERT INTO users (email, password_hash, user_json) VALUES (?, ?, ?)",
            ).use { statement ->
                statement.setString(1, email)
                statement.setString(2, passwordHash)
                statement.setString(3, apiJson.encodeToString(JsonObject.serializer(), user))
                try {
                    statement.executeUpdate()
                } catch (error: SQLException) {
                    if (error.sqlState == "23505") {
                        throw ApiException(
                            io.ktor.http.HttpStatusCode.Conflict,
                            "EMAIL_EXISTS",
                            "Ya existe una cuenta con ese correo.",
                        )
                    }
                    throw error
                }
            }
        }
    }

    override fun update(email: String, transform: (JsonObject) -> JsonObject): JsonObject = synchronized(lock) {
        connection().use { connection ->
            connection.autoCommit = false
            try {
                val updatedWithVersion = update(connection, email, transform)
                connection.commit()
                updatedWithVersion
            } catch (error: Throwable) {
                connection.rollback()
                throw error
            } finally {
                connection.autoCommit = true
            }
        }
    }

    private fun update(connection: Connection, email: String, transform: (JsonObject) -> JsonObject): JsonObject {
        val current = connection.readUser(email)
            ?: throw ApiException(
                io.ktor.http.HttpStatusCode.Unauthorized,
                "UNAUTHORIZED",
                "La sesión ya no es válida.",
            )
        // Bloqueo optimista: la columna version cambia en cada escritura del usuario.
        val currentVersion = current.version
        val updatedVersion = currentVersion + 1
        val updatedWithVersion = JsonObject(transform(current.user) + ("version" to JsonPrimitive(updatedVersion)))
        connection.prepareStatement("UPDATE users SET user_json = ?, version = ? WHERE email = ? AND version = ?").use { statement ->
            statement.setString(1, apiJson.encodeToString(JsonObject.serializer(), updatedWithVersion))
            statement.setLong(2, updatedVersion)
            statement.setString(3, email)
            statement.setLong(4, currentVersion)
            if (statement.executeUpdate() != 1) {
                throw ApiException(
                    io.ktor.http.HttpStatusCode.Conflict,
                    "CONFLICT",
                    "El usuario fue modificado por otra operación. Por favor, reintenta.",
                )
            }
        }
        return updatedWithVersion
    }

    override fun getOrCreateIdempotentResponse(
        idempotencyKey: String,
        userEmail: String,
        lessonId: String,
        requestHash: String,
        computeMutation: (JsonObject) -> IdempotentUserMutation,
    ): String = synchronized(lock) {
        connection().use { connection ->
            connection.autoCommit = false
            try {
                // Check if this idempotency key already exists
                connection.prepareStatement(
                    "SELECT user_email, lesson_id, request_hash, response_json FROM lesson_completions WHERE idempotency_key = ?",
                ).use { statement ->
                    statement.setString(1, idempotencyKey)
                    statement.executeQuery().use { result ->
                        if (result.next()) {
                            val sameRequest = result.getString("user_email") == userEmail &&
                                result.getString("lesson_id") == lessonId &&
                                (result.getString("request_hash") == null || result.getString("request_hash") == requestHash)
                            if (!sameRequest) {
                                throw ApiException(
                                    io.ktor.http.HttpStatusCode.Conflict,
                                    "IDEMPOTENCY_KEY_REUSED",
                                    "La clave de idempotencia ya se utilizó para otra solicitud.",
                                )
                            }
                            connection.commit()
                            return@synchronized result.getString("response_json")
                        }
                    }
                }

                // Compute the response
                val current = connection.readUser(userEmail)
                    ?: throw ApiException(
                        io.ktor.http.HttpStatusCode.Unauthorized,
                        "UNAUTHORIZED",
                        "La sesión ya no es válida.",
                    )
                val mutation = computeMutation(current.user)
                update(connection, userEmail) { mutation.updatedUser }

                // Store the idempotent response
                connection.prepareStatement(
                    """
                    INSERT INTO lesson_completions (idempotency_key, user_email, lesson_id, completed_at, response_json, request_hash)
                    VALUES (?, ?, ?, CURRENT_TIMESTAMP, ?, ?)
                    """.trimIndent(),
                ).use { statement ->
                    statement.setString(1, idempotencyKey)
                    statement.setString(2, userEmail)
                    statement.setString(3, lessonId)
                    statement.setString(4, mutation.responseJson)
                    statement.setString(5, requestHash)
                    statement.executeUpdate()
                }

                connection.commit()
                mutation.responseJson
            } catch (error: Throwable) {
                connection.rollback()
                throw error
            } finally {
                connection.autoCommit = true
            }
        }
    }

    override fun delete(email: String): Boolean = synchronized(lock) {
        connection().use { connection ->
            // lesson_completions se borra en cascada por la clave foránea.
            connection.prepareStatement("DELETE FROM users WHERE email = ?").use { statement ->
                statement.setString(1, email)
                statement.executeUpdate() == 1
            }
        }
    }

    override fun updatePassword(email: String, newPasswordHash: String): Boolean = synchronized(lock) {
        connection().use { connection ->
            connection.prepareStatement("UPDATE users SET password_hash = ? WHERE email = ?").use { statement ->
                statement.setString(1, newPasswordHash)
                statement.setString(2, email)
                statement.executeUpdate() == 1
            }
        }
    }

    private fun connection(): Connection = DriverManager.getConnection(jdbcUrl, username, password)

    private fun Connection.readUser(email: String): UserRecord? =
        prepareStatement("SELECT email, password_hash, user_json, version FROM users WHERE email = ?").use { statement ->
            statement.setString(1, email)
            statement.executeQuery().use { result ->
                if (!result.next()) return@use null
                UserRecord(
                    result.getString("email"),
                    result.getString("password_hash"),
                    apiJson.decodeFromString(JsonObject.serializer(), result.getString("user_json")),
                    result.getLong("version"),
                )
            }
        }
}

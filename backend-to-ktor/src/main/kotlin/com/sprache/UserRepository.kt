package com.sprache

import kotlinx.serialization.json.JsonObject

/** Model returned by persistence. `version` is an optimistic-lock revision, not a user-facing field. */
data class UserRecord(
    val email: String,
    val passwordHash: String,
    val user: JsonObject,
    val version: Long = 0,
    val sessionGeneration: String? = null,
)

/** A successful lesson completion must update user state and save its replay response atomically. */
data class IdempotentUserMutation(
    val updatedUser: JsonObject,
    val responseJson: String,
)

/** Persistence model boundary. Controllers/services depend on this contract, never on a database SDK. */
interface UserRepository : AutoCloseable {
    /** Nombre del almacén ("h2", "firestore"…), visible en `/api/health` y en el log de arranque. */
    val name: String get() = "memory"

    fun initialize()
    fun findByEmail(email: String): UserRecord?
    fun create(email: String, passwordHash: String, user: JsonObject)
    fun update(email: String, transform: (JsonObject) -> JsonObject): JsonObject
    fun updatePassword(email: String, newPasswordHash: String): Boolean

    /** Elimina la cuenta con todo su historial y claves de idempotencia. Devuelve false si no existía. */
    fun delete(email: String): Boolean
    fun getOrCreateIdempotentResponse(
        idempotencyKey: String,
        userEmail: String,
        lessonId: String,
        requestHash: String,
        computeMutation: (JsonObject) -> IdempotentUserMutation,
    ): String

    override fun close() = Unit
}

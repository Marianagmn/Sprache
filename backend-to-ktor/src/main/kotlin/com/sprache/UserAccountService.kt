package com.sprache

import kotlinx.serialization.json.JsonObject
import org.mindrot.jbcrypt.BCrypt
import java.util.Locale

data class AuthenticatedUser(val user: JsonObject, val token: String)

/** Model/service layer for account use cases. HTTP parsing and status mapping stay in Routes.kt. */
class UserAccountService(
    private val users: UserRepository,
    private val tokens: TokenService,
) {
    fun register(
        name: String,
        email: String,
        password: String,
        level: String,
        dailyGoalMinutes: Int,
        motivation: String?,
        timezone: String?,
        placementAssessment: JsonObject?,
    ): AuthenticatedUser {
        val normalizedEmail = email.trim().lowercase(Locale.ROOT)
        if (users.findByEmail(normalizedEmail) != null) {
            throw ApiException(
                io.ktor.http.HttpStatusCode.Conflict,
                "EMAIL_EXISTS",
                "Ya existe una cuenta con ese correo.",
            )
        }
        val user = newUser(name.trim(), normalizedEmail, level, dailyGoalMinutes, motivation, timezone, placementAssessment)
        users.create(normalizedEmail, BCrypt.hashpw(password, BCrypt.gensalt(12)), user)
        return AuthenticatedUser(user, tokens.issue(normalizedEmail))
    }

    /** Borrado definitivo de la cuenta; exige la contraseña actual para evitar borrados accidentales o con un token robado. */
    fun deleteAccount(email: String, password: String) {
        val record = users.findByEmail(email)
        if (record == null || !BCrypt.checkpw(password, record.passwordHash)) {
            throw ApiException(
                io.ktor.http.HttpStatusCode.Forbidden,
                "INVALID_PASSWORD",
                "La contraseña no coincide. No se eliminó la cuenta.",
            )
        }
        users.delete(email)
    }

    fun login(email: String, password: String): AuthenticatedUser {
        val normalizedEmail = email.trim().lowercase(Locale.ROOT)
        val record = users.findByEmail(normalizedEmail)
        if (record == null || !BCrypt.checkpw(password, record.passwordHash)) {
            throw ApiException(
                io.ktor.http.HttpStatusCode.Unauthorized,
                "UNAUTHORIZED",
                "Correo o contraseña incorrectos.",
            )
        }
        return AuthenticatedUser(withDerivedStats(record.user), tokens.issue(normalizedEmail))
    }
}

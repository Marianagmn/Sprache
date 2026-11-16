package com.sprache

import kotlinx.serialization.json.JsonObject
import org.mindrot.jbcrypt.BCrypt
import java.util.Locale

data class AuthenticatedUser(val user: JsonObject, val token: String)

/** Model/service layer for account use cases. HTTP parsing and status mapping stay in Routes.kt. */
class UserAccountService(
    private val users: UserRepository,
    private val tokens: TokenService,
    private val exposeResetCodes: Boolean = !isProduction(),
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

    private data class ResetCode(val code: String, val expiresAt: java.time.Instant, val failedAttempts: Int = 0)

    private val resetCodes = java.util.concurrent.ConcurrentHashMap<String, ResetCode>()

    /**
     * Pide un código de recuperación (RF-023). Seguridad:
     * - La respuesta es idéntica exista o no la cuenta: no se puede averiguar qué correos están registrados.
     * - El código solo viaja en la respuesta en modo demostración (`exposeResetCodes`, por defecto fuera de
     *   producción), porque no hay servicio de correo. En producción se rechaza la petición (503) y no se
     *   emite ningún código: entregarlo a quien lo pide permitiría tomar cualquier cuenta.
     * - Caduca a los 15 minutos y se anula tras 5 intentos fallidos.
     * Devuelve el código a mostrar en demostración (falso si la cuenta no existe) o null si no se expone.
     */
    fun requestPasswordReset(email: String): String? {
        if (!exposeResetCodes) {
            throw ApiException(
                io.ktor.http.HttpStatusCode.ServiceUnavailable,
                "RECOVERY_UNAVAILABLE",
                "La recuperación de contraseña por correo aún no está disponible en esta instalación.",
            )
        }
        val normalizedEmail = email.trim().lowercase(Locale.ROOT)
        val code = java.util.UUID.randomUUID().toString().substring(0, 8).uppercase(Locale.ROOT)
        if (users.findByEmail(normalizedEmail) != null) {
            resetCodes[normalizedEmail] = ResetCode(code, java.time.Instant.now().plusSeconds(RESET_CODE_SECONDS))
        }
        return code
    }

    /** Restablece la contraseña con el código recibido; el mismo error para código ausente, caducado o incorrecto. */
    fun resetPassword(email: String, token: String, newPassword: String) {
        val normalizedEmail = email.trim().lowercase(Locale.ROOT)
        val invalid = ApiException(
            io.ktor.http.HttpStatusCode.BadRequest,
            "INVALID_TOKEN",
            "El código de recuperación es inválido o ha expirado.",
        )
        val entry = resetCodes[normalizedEmail] ?: throw invalid
        if (java.time.Instant.now().isAfter(entry.expiresAt)) {
            resetCodes.remove(normalizedEmail)
            throw invalid
        }
        if (entry.code != token.trim().uppercase(Locale.ROOT)) {
            if (entry.failedAttempts + 1 >= MAX_RESET_ATTEMPTS) resetCodes.remove(normalizedEmail)
            else resetCodes[normalizedEmail] = entry.copy(failedAttempts = entry.failedAttempts + 1)
            throw invalid
        }
        validatePassword(newPassword)
        users.updatePassword(normalizedEmail, BCrypt.hashpw(newPassword, BCrypt.gensalt(12)))
        resetCodes.remove(normalizedEmail)
    }

    private companion object {
        const val RESET_CODE_SECONDS = 900L
        const val MAX_RESET_ATTEMPTS = 5
    }
}

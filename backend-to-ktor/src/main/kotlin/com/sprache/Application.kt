package com.sprache

import com.auth0.jwt.JWT
import com.auth0.jwt.algorithms.Algorithm
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.createApplicationPlugin
import io.ktor.server.application.install
import io.ktor.server.plugins.BadRequestException
import io.ktor.server.plugins.ContentTransformationException
import io.ktor.server.plugins.NotFoundException
import io.ktor.server.plugins.calllogging.CallLogging
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.plugins.cors.routing.CORS
import io.ktor.server.plugins.statuspages.StatusPages
import io.ktor.server.request.header
import io.ktor.server.request.path
import io.ktor.server.response.respond
import io.ktor.server.routing.get
import io.ktor.server.routing.route
import io.ktor.server.routing.routing
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import org.slf4j.Logger
import java.io.File
import java.security.SecureRandom
import java.time.Instant
import java.util.Base64
import java.util.Date

val apiJson = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
}

class ApiException(val statusCode: HttpStatusCode, val code: String, override val message: String) :
    RuntimeException(message)

/**
 * Punto de entrada: ejecuta este `main` desde IntelliJ (flecha verde) o con `./gradlew run`.
 * La configuración del servidor está en `src/main/resources/application.conf`.
 */
fun main(args: Array<String>) = io.ktor.server.netty.EngineMain.main(args)

/** `SPRACHE_ENV=production` activa las comprobaciones de despliegue (secretos, CORS y HTTPS obligatorios). */
internal fun isProduction(): Boolean = setting("SPRACHE_ENV").equals("production", ignoreCase = true)

/** Variables de `backend-to-ktor/.env` (ignorado por git), para configurar el servidor al lanzarlo desde IntelliJ. */
private val dotEnv: Map<String, String> by lazy {
    val file = File(".env")
    if (!file.isFile) emptyMap() else file.readLines()
        .map(String::trim)
        .filter { it.isNotEmpty() && !it.startsWith("#") && it.contains('=') }
        .associate { line -> line.substringBefore('=').trim() to line.substringAfter('=').trim().removeSurrounding("\"") }
}

/** Orden de prioridad: propiedad de la JVM, variable de entorno, archivo `.env`. */
internal fun setting(name: String): String? =
    (System.getProperty(name) ?: System.getenv(name) ?: dotEnv[name])?.takeIf(String::isNotBlank)

/** Emite y verifica los JWT de sesión con una única clave para toda la aplicación. */
class TokenService(secret: String, private val issuer: String, private val ttlSeconds: Long) {
    private val algorithm = Algorithm.HMAC256(secret)
    private val verifier = JWT.require(algorithm).withIssuer(issuer).build()

    init {
        check(ttlSeconds in 60..2_592_000) { "JWT_TTL_SECONDS must be between 60 and 2592000." }
    }

    fun issue(email: String): String {
        val now = Instant.now()
        return JWT.create()
            .withIssuer(issuer)
            .withSubject(email)
            .withIssuedAt(Date.from(now))
            .withExpiresAt(Date.from(now.plusSeconds(ttlSeconds)))
            .sign(algorithm)
    }

    /** Correo del token si la firma, el emisor y la caducidad son válidos; null en cualquier otro caso. */
    fun emailFromToken(token: String): String? =
        runCatching { verifier.verify(token).subject }.getOrNull()?.takeIf(String::isNotBlank)

    fun authenticatedEmail(call: ApplicationCall): String {
        val token = call.request.header(HttpHeaders.Authorization)
            ?.takeIf { it.startsWith("Bearer ", ignoreCase = true) }
            ?.substringAfter(' ')
            ?.trim()
            ?: throw ApiException(HttpStatusCode.Unauthorized, "UNAUTHORIZED", "Se requiere un token Bearer válido.")
        return emailFromToken(token)
            ?: throw ApiException(HttpStatusCode.Unauthorized, "UNAUTHORIZED", "El token no es válido o ha expirado.")
    }
}

/**
 * En producción (`SPRACHE_ENV=production`) JWT_SECRET es obligatorio. En desarrollo se genera
 * una clave aleatoria por máquina y se guarda en `data/.dev-jwt-secret` (ignorada por git) para
 * que el servidor arranque desde IntelliJ sin configuración y las sesiones sobrevivan reinicios.
 */
private fun resolveJwtSecret(log: Logger): String {
    setting("JWT_SECRET")?.let { secret ->
        check(secret.length >= 32) { "JWT_SECRET must have at least 32 characters." }
        return secret
    }
    check(!setting("SPRACHE_ENV").equals("production", ignoreCase = true)) {
        "JWT_SECRET must be configured when SPRACHE_ENV=production."
    }
    val file = File("data/.dev-jwt-secret")
    if (file.isFile) {
        file.readText().trim().takeIf { it.length >= 32 }?.let { return it }
    }
    val generated = Base64.getEncoder().encodeToString(ByteArray(48).also(SecureRandom()::nextBytes))
    runCatching {
        file.parentFile?.mkdirs()
        file.writeText(generated)
    }.onFailure { log.warn("No se pudo guardar la clave JWT de desarrollo; las sesiones no sobrevivirán al reinicio.") }
    log.warn("JWT_SECRET no está definido: se usa una clave local de desarrollo ({}). Define JWT_SECRET al desplegar.", file.path)
    return generated
}

private val DEV_WEB_ORIGINS = listOf("localhost:8081", "127.0.0.1:8081", "localhost:19006")

fun Application.module() {
    val log = environment.log
    val database = createUserRepository(log)
    database.initialize()
    if (database.name == "firestore") {
        log.info("Base de datos: Cloud Firestore.")
    } else {
        log.warn("Base de datos: {} LOCAL de este equipo. Para usar Firebase define FIREBASE_PROJECT_ID (ver README).", database.name)
    }
    val tokens = TokenService(
        secret = resolveJwtSecret(log),
        issuer = setting("JWT_ISSUER") ?: "sprache-api",
        ttlSeconds = setting("JWT_TTL_SECONDS")?.toLongOrNull() ?: 86_400L,
    )
    val accounts = UserAccountService(database, tokens)
    val content = ContentCatalog()
    log.info(
        "Catálogo cargado: {} actividades, {} lecciones, {} lecturas, {} módulos de teoría.",
        content.activities.size, content.lessons.size, content.readings.size, content.theory.size,
    )

    install(CallLogging) {
        filter { call -> call.request.path().startsWith("/api") }
    }
    install(ContentNegotiation) {
        json(apiJson)
    }
    install(CORS) {
        // Sin CORS_ORIGINS solo se permite Expo web en esta misma máquina (desarrollo).
        val origins = setting("CORS_ORIGINS")?.split(',')?.map(String::trim)?.filter(String::isNotEmpty)
            ?: DEV_WEB_ORIGINS
        origins.forEach { allowHost(it, schemes = if (isProduction()) listOf("https") else listOf("http", "https")) }
        allowHeader(HttpHeaders.Authorization)
        allowHeader(HttpHeaders.ContentType)
        allowHeader(HttpHeaders.Accept)
        allowHeader("Idempotency-Key")
        allowMethod(HttpMethod.Get)
        allowMethod(HttpMethod.Post)
        allowMethod(HttpMethod.Put)
        allowMethod(HttpMethod.Delete)
        allowMethod(HttpMethod.Options)
    }
    val production = isProduction()
    if (production) {
        // En producción nada se deja al valor de desarrollo: orígenes web explícitos y solo HTTPS.
        checkNotNull(setting("CORS_ORIGINS")) { "CORS_ORIGINS must be configured when SPRACHE_ENV=production." }
    }
    install(createApplicationPlugin("SecurityHeaders") {
        onCall { call ->
            call.response.headers.append("X-Content-Type-Options", "nosniff")
            call.response.headers.append("Referrer-Policy", "no-referrer")
            if (call.request.path().startsWith("/api")) call.response.headers.append("Cache-Control", "no-store")
            if (production) {
                call.response.headers.append("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
                // El TLS lo termina el proxy o la plataforma; aquí se rechaza lo que llegó sin cifrar.
                val forwardedProto = call.request.header("X-Forwarded-Proto")?.substringBefore(',')?.trim()
                if (!forwardedProto.equals("https", ignoreCase = true) && call.request.path() != "/api/health") {
                    call.respond(HttpStatusCode.Forbidden, errorBody("HTTPS_REQUIRED", "Esta API solo acepta conexiones HTTPS."))
                }
            }
        }
    })
    install(StatusPages) {
        exception<ApiException> { call, cause ->
            call.respond(cause.statusCode, errorBody(cause.code, cause.message))
        }
        exception<ContentTransformationException> { call, _ ->
            call.respond(HttpStatusCode.BadRequest, errorBody("BAD_REQUEST", "El cuerpo JSON no es válido."))
        }
        exception<BadRequestException> { call, _ ->
            call.respond(HttpStatusCode.BadRequest, errorBody("BAD_REQUEST", "El cuerpo JSON no es válido."))
        }
        exception<NotFoundException> { call, cause ->
            call.respond(HttpStatusCode.NotFound, errorBody("NOT_FOUND", cause.message ?: "Recurso no encontrado."))
        }
        exception<Throwable> { call, cause ->
            log.error("Unhandled API error", cause)
            call.respond(HttpStatusCode.InternalServerError, errorBody("INTERNAL_ERROR", "Ocurrió un error interno."))
        }
        status(HttpStatusCode.NotFound) { call, status ->
            call.respond(status, errorBody("NOT_FOUND", "La ruta solicitada no existe."))
        }
    }

    routing {
        get("/") {
            call.respond(buildJsonObject {
                put("name", JsonPrimitive("Sprache API"))
                put("status", JsonPrimitive("ok"))
                put("health", JsonPrimitive("/api/health"))
            })
        }
        route("/api") {
            get("/health") {
                    call.respond(buildJsonObject {
                    put("status", JsonPrimitive("ok"))
                    // Permite comprobar de un vistazo dónde se están guardando las cuentas.
                    put("database", JsonPrimitive(database.name))
                })
            }
            authRoutes(database, tokens, accounts)
            catalogRoutes(content)
            lessonRoutes(database, tokens, content)
            progressRoutes(database, tokens)
            achievementRoutes(database, tokens)
            placementRoutes()
            mascotRoutes(database, tokens)
            aiRoutes()
        }
    }

    monitor.subscribe(io.ktor.server.application.ApplicationStopped) {
        runCatching { database.close() }
            .onFailure { log.warn("No se pudo cerrar el repositorio al detener Ktor.", it) }
    }
}

/** Composition root selects persistence once; controllers depend only on UserRepository. */
internal fun createUserRepository(log: Logger): UserRepository {
    // Con un proyecto de Firebase configurado se usa Firestore; sin él, la base H2 local de desarrollo.
    val provider = setting("SPRACHE_DATABASE_PROVIDER")?.lowercase()
        ?: if (setting("FIREBASE_PROJECT_ID") != null) "firestore" else "h2"
    return when (provider) {
        "h2" -> UserDatabase(
            setting("SPRACHE_DB_URL") ?: "jdbc:h2:file:./data/sprache;DB_CLOSE_ON_EXIT=FALSE",
            setting("SPRACHE_DB_USER") ?: "sa",
            System.getProperty("SPRACHE_DB_PASSWORD") ?: System.getenv("SPRACHE_DB_PASSWORD") ?: "",
        )
        "firestore" -> {
            val projectId = setting("FIREBASE_PROJECT_ID")
                ?: throw IllegalStateException("FIREBASE_PROJECT_ID must be configured when SPRACHE_DATABASE_PROVIDER=firestore.")
            val emulatorHost = setting("FIRESTORE_EMULATOR_HOST")
            log.info(
                "Usando Firestore para persistencia (proyecto={}, emulador={}).",
                projectId,
                emulatorHost ?: "no",
            )
            FirestoreUserRepository.connect(projectId, emulatorHost, setting("FIRESTORE_DATABASE_ID"))
        }
        else -> throw IllegalStateException("SPRACHE_DATABASE_PROVIDER must be 'h2' or 'firestore'.")
    }
}

internal fun errorBody(code: String, message: String) = buildJsonObject {
    put("error", JsonPrimitive(code))
    put("message", JsonPrimitive(message))
}

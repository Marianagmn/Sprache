package com.sprache

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.header
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import java.security.MessageDigest
import java.time.Instant
import java.util.Locale

private fun badRequest(message: String) = ApiException(HttpStatusCode.BadRequest, "BAD_REQUEST", message)

private fun ApplicationCall.currentUser(database: UserRepository, tokens: TokenService): JsonObject =
    database.findByEmail(tokens.authenticatedEmail(this))?.user
        ?: throw ApiException(HttpStatusCode.Unauthorized, "UNAUTHORIZED", "La sesión ya no es válida.")

private fun userResponse(user: JsonObject) = buildJsonObject { put("user", withDerivedStats(user)) }

// ---------------------------------------------------------------------------------------------
// Autenticación y perfil
// ---------------------------------------------------------------------------------------------

internal fun Route.authRoutes(database: UserRepository, tokens: TokenService, accounts: UserAccountService) {
    route("/auth") {
        post("/register") {
            val body = call.receive<JsonObject>()
            val name = body.string("name").trim()
            val email = body.string("email").trim().lowercase(Locale.ROOT)
            val password = body.string("password")
            val level = (body.stringOrNull("initialLevel") ?: body.stringOrNull("level") ?: "A1").removePrefix("Nivel ")
            val goal = body.intOrNull("dailyGoalMinutes") ?: body.intOrNull("dailyGoal") ?: 10
            validateCredentials(name, email, password)
            if (level !in CEFR_LEVELS) throw badRequest("El nivel inicial no es válido.")
            validateDailyGoal(goal)
            val timezone = body.stringOrNull("timezone")?.also(::validateTimezone)
            val placement = (body["placementAssessment"] as? JsonObject)
                ?.takeIf { it.stringOrNull("recommendedLevel") in CEFR_LEVELS }
            val result = accounts.register(
                name,
                email,
                password,
                level,
                goal,
                body.stringOrNull("motivation"),
                timezone,
                placement,
            )
            call.respond(HttpStatusCode.Created, authResponse(result.user, result.token))
        }
        post("/login") {
            val body = call.receive<JsonObject>()
            val email = body.string("email").trim().lowercase(Locale.ROOT)
            val password = body.string("password")
            val result = accounts.login(email, password)
            call.respond(authResponse(result.user, result.token))
        }
        post("/forgot-password") {
            val body = call.receive<JsonObject>()
            val email = body.string("email").trim().lowercase(Locale.ROOT)
            val code = accounts.requestPasswordReset(email)
            // Respuesta igual exista o no la cuenta. El código solo se incluye en modo demostración (sin servicio de correo).
            call.respond(HttpStatusCode.OK, buildJsonObject {
                put("message", JsonPrimitive("Si el correo está registrado, se ha generado un código de recuperación."))
                code?.let { put("resetToken", JsonPrimitive(it)) }
            })
        }
        post("/reset-password") {
            val body = call.receive<JsonObject>()
            val email = body.string("email").trim().lowercase(Locale.ROOT)
            val token = body.string("token")
            val newPassword = body.string("newPassword")
            accounts.resetPassword(email, token, newPassword)
            call.respond(HttpStatusCode.OK, buildJsonObject {
                put("message", JsonPrimitive("Contraseña actualizada con éxito."))
            })
        }
        get("/me") {
            call.respond(userResponse(call.currentUser(database, tokens)))
        }
        // Renueva el token antes de que caduque; el anterior sigue valiendo hasta su propia expiración.
        post("/refresh") {
            val email = tokens.authenticatedEmail(call)
            val user = database.findByEmail(email)?.user
                ?: throw ApiException(HttpStatusCode.Unauthorized, "UNAUTHORIZED", "La sesión ya no es válida.")
            call.respond(authResponse(withDerivedStats(user), tokens.issue(email)))
        }
        // Copia de todos los datos de la cuenta (sin la contraseña) para que el usuario los conserve.
        get("/export") {
            val user = withDerivedStats(call.currentUser(database, tokens))
            call.response.headers.append("Content-Disposition", "attachment; filename=\"sprache-datos.json\"")
            call.respond(buildJsonObject {
                put("exportedAt", JsonPrimitive(Instant.now().toString()))
                put("format", JsonPrimitive("sprache-export-v1"))
                put("user", user)
            })
        }
        delete("/account") {
            val email = tokens.authenticatedEmail(call)
            val body = call.receive<JsonObject>()
            accounts.deleteAccount(email, body.string("password"))
            call.respond(buildJsonObject { put("deleted", JsonPrimitive(true)) })
        }
        put("/profile") {
            val email = tokens.authenticatedEmail(call)
            val updates = call.receive<JsonObject>()
            val user = database.update(email) { existing ->
                val changedName = updates.stringOrNull("name")?.trim()
                if (changedName != null && changedName.length !in 1..80) {
                    throw badRequest("El nombre debe tener entre 1 y 80 caracteres.")
                }
                val goal = (updates.intOrNull("dailyGoalMinutes") ?: updates.intOrNull("dailyGoal"))?.also(::validateDailyGoal)
                val timezone = updates.stringOrNull("timezone")?.also(::validateTimezone)
                val preferences = (updates["preferences"] as? JsonObject)?.let(::validatedPreferences)
                withDerivedStats(existing.withFields(buildJsonObject {
                    changedName?.let { put("name", JsonPrimitive(it)) }
                    goal?.let {
                        put("dailyGoalMinutes", JsonPrimitive(it))
                        put("dailyGoal", JsonPrimitive(it))
                    }
                    timezone?.let { put("timezone", JsonPrimitive(it)) }
                    (updates["avatar"] as? JsonPrimitive)?.let { put("avatar", it) }
                    preferences?.let { put("preferences", mergeObjects(existing["preferences"] as? JsonObject, it)) }
                }))
            }
            call.respond(buildJsonObject { put("user", user) })
        }
    }
}

private fun authResponse(user: JsonObject, token: String) = buildJsonObject {
    put("token", JsonPrimitive(token))
    put("user", user)
}

private fun validateCredentials(name: String, email: String, password: String) {
    if (name.length !in 1..80) throw badRequest("El nombre debe tener entre 1 y 80 caracteres.")
    if (!Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$").matches(email) || email.length > 254) {
        throw badRequest("El correo no tiene un formato válido.")
    }
    validatePassword(password)
}

/** Misma regla para registrarse y para restablecer la contraseña. */
internal fun validatePassword(password: String) {
    if (password.length < 8 || password.toByteArray(Charsets.UTF_8).size > 72) {
        throw badRequest("La contraseña debe tener al menos 8 caracteres y no superar el límite seguro de BCrypt.")
    }
}

private fun validateDailyGoal(goal: Int) {
    if (goal !in 1..240) throw badRequest("La meta diaria debe estar entre 1 y 240 minutos.")
}

private fun validateTimezone(timezone: String) {
    if (!isValidTimezone(timezone)) throw badRequest("La zona horaria no es válida.")
}

/** Preferencias admitidas; las claves desconocidas se descartan para no guardar datos arbitrarios. */
private fun validatedPreferences(preferences: JsonObject): JsonObject = buildJsonObject {
    listOf("hapticsEnabled", "notificationsEnabled", "reduceMotion").forEach { key ->
        preferences[key]?.let { value ->
            val flag = (value as? JsonPrimitive)?.takeIf { !it.isString }?.booleanOrNull
                ?: throw badRequest("$key debe ser un valor booleano.")
            put(key, JsonPrimitive(flag))
        }
    }
    preferences["reviewOrder"]?.let { value ->
        val order = (value as? JsonPrimitive)?.contentOrNull?.takeIf { it in setOf("interleaved", "priority") }
            ?: throw badRequest("reviewOrder debe ser interleaved o priority.")
        put("reviewOrder", JsonPrimitive(order))
    }
    preferences["sessionMinutes"]?.let { value ->
        if (value is JsonNull) {
            put("sessionMinutes", JsonNull)
        } else {
            val minutes = (value as? JsonPrimitive)?.intOrNull?.takeIf { it in 1..120 }
                ?: throw badRequest("sessionMinutes debe estar entre 1 y 120 minutos, o ser null.")
            put("sessionMinutes", JsonPrimitive(minutes))
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Catálogo público
// ---------------------------------------------------------------------------------------------

internal fun Route.catalogRoutes(content: ContentCatalog) {
    get("/activities") {
        val level = call.request.queryParameters["level"]?.uppercase()
        val category = call.request.queryParameters["category"]
        val activities = content.activities.filter { item ->
            (level.isNullOrBlank() || level == "TODOS" || item.stringOrNull("levelCode") == level) &&
                (category.isNullOrBlank() || category.equals("Todos", ignoreCase = true) ||
                    item.stringOrNull("category")?.equals(category, ignoreCase = true) == true)
        }
        call.respond(JsonArray(activities.map { activity ->
            val count = content.lessons.count { it.stringOrNull("activityId") == activity.stringOrNull("id") }
            activity.withFields(buildJsonObject { put("lessonCount", JsonPrimitive(count)) })
        }))
    }
    get("/readings") {
        val level = call.request.queryParameters["level"]?.uppercase()
        call.respond(JsonArray(content.readings.filter { item ->
            level.isNullOrBlank() || item.stringOrNull("level")?.uppercase() == level
        }))
    }
    get("/theory") {
        val level = call.request.queryParameters["level"]?.uppercase()
        call.respond(JsonArray(content.theory.filter { item ->
            level.isNullOrBlank() || item.stringOrNull("level")?.uppercase() == level
        }))
    }
}

// ---------------------------------------------------------------------------------------------
// Lecciones y repasos
// ---------------------------------------------------------------------------------------------

private const val SPACED_REVIEW = "spaced-review"
private const val FAILED_WORDS_REVIEW = "failed-words-review"

private fun termOf(question: JsonObject): String? =
    (question.nestedString("vocabulary", "term") ?: question.stringOrNull("word"))?.trim()?.lowercase(Locale.ROOT)

private fun catalogQuestionFor(term: String, content: ContentCatalog): JsonObject? =
    content.questions.firstOrNull { question ->
        question.stringOrNull("word").equals(term, true) || question.nestedString("vocabulary", "term").equals(term, true)
    }

/** Categoría de la actividad a la que pertenece la pregunta; sirve para intercalar los repasos. */
private fun categoryOf(question: JsonObject, content: ContentCatalog): String {
    val id = question.stringOrNull("id")
    val term = termOf(question)
    val lesson = content.lessons.firstOrNull { lesson ->
        lesson.objectList("questions").any { it.stringOrNull("id") == id || (term != null && termOf(it) == term) }
    }
    return content.activities.firstOrNull { it.stringOrNull("id") == lesson?.stringOrNull("activityId") }?.stringOrNull("category")
        ?: question.stringOrNull("type") ?: "multiple-choice"
}

/** `preferences.reviewOrder`: "interleaved" (por defecto) alterna categorías; "priority" deja primero lo más urgente. */
private fun orderReview(questions: List<JsonObject>, user: JsonObject, content: ContentCatalog): List<JsonObject> =
    if (user.objectOrEmpty("preferences").stringOrNull("reviewOrder") == "priority") questions
    else interleaveByCategory(questions) { categoryOf(it, content) }

/** Hasta 5 palabras cuyo repaso espaciado ya venció, de la más atrasada a la más reciente. */
private fun spacedReviewQuestions(user: JsonObject, content: ContentCatalog, now: Instant): List<JsonObject> =
    user.objectOrEmpty("wordProgress").entries
        .filter { (_, progress) ->
            val dueAt = (progress as? JsonObject)?.stringOrNull("nextReviewAt")
            dueAt == null || runCatching { !Instant.parse(dueAt).isAfter(now) }.getOrDefault(false)
        }
        .sortedBy { (it.value as? JsonObject)?.stringOrNull("nextReviewAt") ?: "" }
        .mapNotNull { (term, _) ->
            catalogQuestionFor(term, content)?.withFields(buildJsonObject { put("id", JsonPrimitive("review-$term")) })
        }
        .take(5)

/** Hasta 10 palabras falladas, empezando por las que llevan más tiempo pendientes. */
private fun failedWordsQuestions(user: JsonObject): List<JsonObject> =
    user.objectOrEmpty("failedWords").entries
        .sortedBy { (it.value as? JsonObject)?.stringOrNull("lastFailedAt") ?: "" }
        .mapIndexedNotNull { index, (key, value) ->
            ((value as? JsonObject)?.get("question") as? JsonObject)
                ?.withFields(buildJsonObject { put("id", JsonPrimitive("failed-review-$index-$key")) })
        }
        .take(10)

/**
 * Preguntas de un repaso. Si la app indica `reviewTerms` (las palabras que mostró, en su orden),
 * se corrige exactamente ese repaso: cada palabra debe pertenecer al progreso del usuario.
 */
private fun reviewLesson(id: String, user: JsonObject, content: ContentCatalog, reviewTerms: List<String>? = null): JsonObject {
    val questions = when {
        reviewTerms != null -> {
            if (reviewTerms.isEmpty() || reviewTerms.size > 20) throw badRequest("reviewTerms debe tener entre 1 y 20 palabras.")
            val source = user.objectOrEmpty(if (id == SPACED_REVIEW) "wordProgress" else "failedWords")
            reviewTerms.map { rawTerm ->
                val key = rawTerm.trim().lowercase(Locale.ROOT)
                val question = if (id == SPACED_REVIEW) {
                    catalogQuestionFor(key, content).takeIf { key in source }
                } else {
                    source.objectOrEmpty(key)["question"] as? JsonObject
                }
                question ?: throw badRequest("La palabra «$rawTerm» no forma parte de tus repasos.")
            }
        }
        id == SPACED_REVIEW -> orderReview(spacedReviewQuestions(user, content, Instant.now()), user, content)
        else -> orderReview(failedWordsQuestions(user), user, content)
    }
    return buildJsonObject {
        put("id", JsonPrimitive(id))
        put("title", JsonPrimitive(if (id == SPACED_REVIEW) "Repaso de palabras" else "Repasar palabras"))
        put("activityId", JsonPrimitive(id))
        put("durationMinutes", JsonPrimitive(maxOf(1, (questions.size + 1) / 2)))
        put("questions", JsonArray(questions))
    }
}

private const val MAX_DRAFT_BYTES = 64 * 1024
/** Una sesión no puede durar más que esto; lo que exceda se recorta (la sesión no se pierde). */
internal const val MAX_SESSION_SECONDS = 2 * 60 * 60
/** Margen para relojes y red al comparar la duración declarada con el tiempo real transcurrido. */
private const val DURATION_TOLERANCE_SECONDS = 10L

private fun ApplicationCall.idempotencyKey(required: Boolean): String? {
    val key = request.header("Idempotency-Key")
    if (key == null) {
        if (required) throw badRequest("Se requiere el header Idempotency-Key.")
        return null
    }
    if (key.isBlank() || key.length > 128) throw badRequest("Idempotency-Key debe tener entre 1 y 128 caracteres.")
    return key
}

private fun requestHash(body: JsonObject): String = MessageDigest.getInstance("SHA-256")
    .digest(body.toString().toByteArray(Charsets.UTF_8))
    .joinToString("") { byte -> "%02x".format(byte) }

/**
 * Escritura que no es idempotente por naturaleza (suma contadores). Con `Idempotency-Key` un
 * reintento devuelve la respuesta original sin aplicar el cambio dos veces.
 */
private fun UserRepository.idempotentWrite(
    call: ApplicationCall,
    email: String,
    operation: String,
    body: JsonObject,
    respond: (JsonObject) -> JsonObject,
    transform: (JsonObject) -> JsonObject,
): JsonObject {
    val key = call.idempotencyKey(required = false) ?: return respond(update(email, transform))
    val response = getOrCreateIdempotentResponse(key, email, operation, requestHash(body)) { user ->
        // update() añade la versión al guardar; aquí la respuesta se calcula sobre el usuario ya transformado.
        val updated = transform(user)
        IdempotentUserMutation(updated, apiJson.encodeToString(JsonObject.serializer(), respond(updated)))
    }
    return apiJson.decodeFromString(JsonObject.serializer(), response)
}

internal fun Route.lessonRoutes(database: UserRepository, tokens: TokenService, content: ContentCatalog) {
    route("/lessons") {
        get("/$SPACED_REVIEW") {
            call.respond(reviewLesson(SPACED_REVIEW, call.currentUser(database, tokens), content))
        }
        get("/$FAILED_WORDS_REVIEW") {
            call.respond(reviewLesson(FAILED_WORDS_REVIEW, call.currentUser(database, tokens), content))
        }
        get("/by-activity/{activityId}") {
            val activityId = call.parameters["activityId"] ?: throw badRequest("Falta activityId.")
            val lesson = content.lessons.firstOrNull { it.stringOrNull("activityId") == activityId }
                ?: throw ApiException(HttpStatusCode.NotFound, "NOT_FOUND", "No se encontró una lección para esa actividad.")
            call.respond(lesson)
        }
        // Lección en curso: se guarda en el servidor para poder retomarla tras cerrar sesión o en otro dispositivo.
        put("/draft") {
            val email = tokens.authenticatedEmail(call)
            val body = call.receive<JsonObject>()
            val activityId = body.stringOrNull("activityId")?.takeIf(String::isNotBlank)
                ?: throw badRequest("activityId es obligatorio.")
            if (body.toString().toByteArray(Charsets.UTF_8).size > MAX_DRAFT_BYTES) {
                throw ApiException(HttpStatusCode.PayloadTooLarge, "DRAFT_TOO_LARGE", "El borrador de la lección es demasiado grande.")
            }
            val now = Instant.now()
            val updated = database.update(email) { user ->
                val previous = user.objectOrEmpty("activeLessonProgress")
                val sameAttempt = previous.stringOrNull("activityId") == activityId &&
                    previous.stringOrNull("completionId") == body.stringOrNull("completionId")
                user.withFields(buildJsonObject {
                    put("activeLessonProgress", body.withFields(buildJsonObject {
                        put("status", JsonPrimitive("in_progress"))
                        // startedAt lo fija el servidor la primera vez; la app no puede adelantarlo.
                        put("startedAt", JsonPrimitive(previous.stringOrNull("startedAt")?.takeIf { sameAttempt } ?: now.toString()))
                        put("updatedAt", JsonPrimitive(now.toString()))
                    }))
                })
            }
            call.respond(buildJsonObject { put("activeLessonProgress", updated.objectOrEmpty("activeLessonProgress")) })
        }
        delete("/draft") {
            database.update(tokens.authenticatedEmail(call)) { user ->
                user.withFields(buildJsonObject { put("activeLessonProgress", JsonNull) })
            }
            call.respond(buildJsonObject { put("activeLessonProgress", JsonNull) })
        }
        post("/{id}/complete") {
            val lessonId = call.parameters["id"] ?: throw badRequest("Falta el ID de la lección.")
            val userEmail = tokens.authenticatedEmail(call)
            val body = call.receive<JsonObject>()
            val idempotencyKey = call.idempotencyKey(required = true)!!
            val requestHash = requestHash(body)

            val responseJson = database.getOrCreateIdempotentResponse(
                idempotencyKey,
                userEmail,
                lessonId,
                requestHash,
            ) { userBefore ->
                val now = Instant.now()
                val lesson = when (lessonId) {
                    SPACED_REVIEW, FAILED_WORDS_REVIEW -> reviewLesson(
                        lessonId, userBefore, content,
                        (body["reviewTerms"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull },
                    )
                    else -> content.lessons.firstOrNull { it.stringOrNull("id") == lessonId }
                        ?: throw ApiException(HttpStatusCode.NotFound, "NOT_FOUND", "No se encontró la lección.")
                }
                val questions = lesson.objectList("questions")
                val answers = body.jsonArrayOf("answers")
                if (answers.size != questions.size) throw badRequest("Debe enviarse una respuesta por cada pregunta.")
                val declaredDuration = body.intOrNull("durationSeconds") ?: 0
                if (declaredDuration !in 0..86_400) throw badRequest("La duración de la sesión no es válida.")
                val activityId = body.stringOrNull("activityId") ?: lesson.stringOrNull("activityId") ?: lessonId
                // El tiempo lo declara la app, pero el servidor no acepta más de lo que pudo ocurrir:
                // ni más que el máximo por sesión, ni más que el tiempo real desde que empezó la lección.
                val draft = userBefore.objectOrEmpty("activeLessonProgress").takeIf { it.stringOrNull("activityId") == activityId }
                val startedAt = draft?.stringOrNull("startedAt")?.let { runCatching { Instant.parse(it) }.getOrNull() }
                val wallClockLimit = startedAt?.let { java.time.Duration.between(it, now).seconds + DURATION_TOLERANCE_SECONDS }
                val duration = listOfNotNull(declaredDuration.toLong(), MAX_SESSION_SECONDS.toLong(), wallClockLimit)
                    .min().coerceAtLeast(0).toInt()
                val hints = body.jsonArrayOf("hintsUsed")
                val results = questions.mapIndexed { index, question ->
                    val term = question.nestedString("vocabulary", "term") ?: question.stringOrNull("word")
                    buildJsonObject {
                        term?.let { put("term", JsonPrimitive(it)) }
                        put("translation", JsonPrimitive(question.nestedString("vocabulary", "translation").orEmpty()))
                        put("correct", JsonPrimitive(isCorrectAnswer(question, answers.getOrNull(index))))
                        put("hintUsed", JsonPrimitive((hints.getOrNull(index) as? JsonPrimitive)?.booleanOrNull == true))
                    }
                }
                val correctCount = results.count { it.booleanOrNull("correct") == true }
                val session = buildJsonObject {
                    put("activityId", JsonPrimitive(activityId))
                    put("status", JsonPrimitive("completed"))
                    put("startedAt", JsonPrimitive((startedAt ?: now.minusSeconds(duration.toLong())).toString()))
                    put("completedAt", JsonPrimitive(now.toString()))
                    put("durationSeconds", JsonPrimitive(duration))
                    put("durationSource", JsonPrimitive(if (duration < declaredDuration) "clamped" else "measured"))
                    put("correctAnswers", JsonPrimitive(correctCount))
                    put("totalQuestions", JsonPrimitive(questions.size))
                    put("scorePercentage", JsonPrimitive(if (questions.isEmpty()) 0 else correctCount * 100 / questions.size))
                    put("wordResults", JsonArray(results))
                }
                val updated = addCompletedSession(userBefore, session, lesson, results, now)
                val zone = userZone(updated)
                val sessionsBefore = userBefore.objectList("sessions")
                val sessionsAfter = updated.objectList("sessions")
                val responseJson = apiJson.encodeToString(JsonObject.serializer(), buildJsonObject {
                    put("session", sessionsAfter.last())
                    put("updatedUser", updated)
                    // Misma fórmula que el total: la app nunca tiene que recalcular el XP ganado.
                    put("xpGained", JsonPrimitive(calculateXp(sessionsAfter) - calculateXp(sessionsBefore)))
                    put("experience", experienceSummary(sessionsAfter))
                    put("unlockedAchievements", JsonArray(
                        newlyUnlockedNotices(sessionsBefore, sessionsAfter, now.atZone(zone).toLocalDate(), zone, userBefore),
                    ))
                })
                IdempotentUserMutation(updated, responseJson)
            }

            call.respond(apiJson.decodeFromString(JsonObject.serializer(), responseJson))
        }
        get("/{id}") {
            val id = call.parameters["id"] ?: throw badRequest("Falta el ID de la lección.")
            val lesson = content.lessons.firstOrNull { it.stringOrNull("id") == id }
                ?: throw ApiException(HttpStatusCode.NotFound, "NOT_FOUND", "No se encontró la lección.")
            call.respond(lesson)
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Progreso
// ---------------------------------------------------------------------------------------------

/**
 * Fusiona el avance de un módulo igual que `updateLearningProgress` en la app: los contadores se
 * incrementan, las listas se unen sin duplicados y un módulo completado no vuelve a pendiente.
 */
internal fun mergeLearningModule(previous: JsonObject, payload: JsonObject): JsonObject {
    val next = previous.toMutableMap()
    payload.forEach { (property, value) ->
        val before = previous[property]
        when {
            property == "playCountIncrement" -> {
                val increment = (value as? JsonPrimitive)?.intOrNull ?: 0
                if (increment > 0) next["playCount"] = JsonPrimitive((previous.intOrNull("playCount") ?: 0) + increment.coerceAtMost(100))
            }
            value is JsonArray && before is JsonArray -> next[property] = JsonArray((before + value).distinct())
            property == "completed" && (before as? JsonPrimitive)?.booleanOrNull == true -> Unit
            else -> next[property] = value
        }
    }
    return JsonObject(next)
}

internal fun Route.progressRoutes(database: UserRepository, tokens: TokenService) {
    route("/progress") {
        get {
            val user = withDerivedStats(call.currentUser(database, tokens))
            val sessions = user.objectList("sessions")
            val zone = userZone(user)
            val today = Instant.now().atZone(zone).toLocalDate()
            val monday = weekStart(today)
            val weekly = listOf("Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom").mapIndexed { offset, label ->
                val date = monday.plusDays(offset.toLong())
                val daySessions = sessions.filter { sessionDate(it, zone) == date }
                val seconds = daySessions.sumOf { (it.intOrNull("durationSeconds") ?: 0).coerceAtLeast(0) }
                buildJsonObject {
                    put("date", JsonPrimitive(date.toString()))
                    put("day", JsonPrimitive(label))
                    put("minutes", JsonPrimitive(seconds / 60))
                    put("seconds", JsonPrimitive(seconds))
                    put("sessions", JsonPrimitive(daySessions.size))
                    put("active", JsonPrimitive(daySessions.isNotEmpty()))
                }
            }
            call.respond(buildJsonObject {
                listOf(
                    "streak", "streakDays", "longestStreak", "totalLearningDays", "xp", "studiedSeconds",
                    "studiedMinutes", "todaySeconds", "todayGoalReached", "totalSessions", "accuracy", "learnedWords",
                ).forEach { key -> user[key]?.let { put(key, it) } }
                put("experience", experienceSummary(sessions))
                put("dailyGoalMinutes", JsonPrimitive(user.intOrNull("dailyGoalMinutes") ?: 10))
                put("timezone", JsonPrimitive(zone.id))
                put("weeklyActivity", JsonArray(weekly))
            })
        }
        post("/failed-word") {
            val email = tokens.authenticatedEmail(call)
            val body = call.receive<JsonObject>()
            val question = body["question"] as? JsonObject ?: throw badRequest("question debe ser un objeto JSON.")
            val correct = body.booleanOrNull("correct") ?: throw badRequest("correct debe ser un valor booleano.")
            val term = (question.nestedString("vocabulary", "term") ?: question.stringOrNull("word"))?.trim()
            if (term.isNullOrEmpty()) throw badRequest("La pregunta debe identificar una palabra.")
            val key = term.lowercase(Locale.ROOT)
            val response = database.idempotentWrite(
                call, email, "failed-word", body,
                respond = { user -> buildJsonObject { put("failedWords", user.objectOrEmpty("failedWords")) } },
            ) { user ->
                val failedWords = user.objectOrEmpty("failedWords")
                val nextFailedWords = if (correct) {
                    JsonObject(failedWords - key)
                } else {
                    val previous = failedWords.objectOrEmpty(key)
                    failedWords.withFields(buildJsonObject {
                        put(key, previous.withFields(buildJsonObject {
                            put("term", JsonPrimitive(term))
                            put("translation", JsonPrimitive(question.nestedString("vocabulary", "translation") ?: ""))
                            put("question", question)
                            put("mistakes", JsonPrimitive((previous.intOrNull("mistakes") ?: 0) + 1))
                            put("lastFailedAt", JsonPrimitive(Instant.now().toString()))
                        }))
                    })
                }
                user.withFields(buildJsonObject { put("failedWords", nextFailedWords) })
            }
            call.respond(response)
        }
        post("/learning-module") {
            val email = tokens.authenticatedEmail(call)
            val body = call.receive<JsonObject>()
            val type = body.string("type")
            val moduleId = body.string("moduleId")
            val payload = body["payload"] as? JsonObject ?: throw badRequest("payload debe ser un objeto JSON.")
            if (type !in setOf("readings", "theory", "pronunciation") || moduleId.isBlank()) {
                throw badRequest("type y moduleId deben ser válidos.")
            }
            val response = database.idempotentWrite(
                call, email, "learning-module", body,
                respond = { user ->
                    buildJsonObject {
                        put("success", JsonPrimitive(true))
                        put("learningProgress", user.objectOrEmpty("learningProgress"))
                    }
                },
            ) { user ->
                val progress = user.objectOrEmpty("learningProgress")
                val section = progress.objectOrEmpty(type)
                val merged = mergeLearningModule(section.objectOrEmpty(moduleId), payload)
                user.withFields(buildJsonObject {
                    put("learningProgress", progress.withFields(buildJsonObject {
                        put(type, section.withFields(buildJsonObject { put(moduleId, merged) }))
                    }))
                })
            }
            call.respond(response)
        }
        post("/reset") {
            val updated = database.update(tokens.authenticatedEmail(call), ::resetUserProgress)
            call.respond(buildJsonObject { put("user", updated) })
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Logros y retos
// ---------------------------------------------------------------------------------------------

internal fun Route.achievementRoutes(database: UserRepository, tokens: TokenService) {
    get("/achievements") {
        val user = call.currentUser(database, tokens)
        val sessions = user.objectList("sessions")
        val zone = userZone(user)
        call.respond(buildJsonObject {
            put("experience", experienceSummary(sessions))
            put("achievements", JsonArray(achievements(sessions, zone)))
            put("weeklyChallenges", JsonArray(weeklyChallenges(sessions, Instant.now().atZone(zone).toLocalDate(), zone, user)))
        })
    }
}

// ---------------------------------------------------------------------------------------------
// Evaluación inicial
// ---------------------------------------------------------------------------------------------

private data class PlacementQuestion(val id: String, val prompt: String, val options: List<String>, val answer: String)

/** Debe coincidir con PLACEMENT_QUESTIONS en `Sprache/services/placementAssessmentService.js`. */
private val PLACEMENT_QUESTIONS = listOf(
    PlacementQuestion("placement-vocabulary", "¿Qué significa “Haus”?", listOf("Casa", "Agua", "Libro", "Árbol"), "Casa"),
    PlacementQuestion("placement-articles", "Elige la frase correcta: “___ Tisch ist neu.”", listOf("Der", "Die", "Das", "Ein"), "Der"),
    PlacementQuestion(
        "placement-word-order",
        "¿Cuál frase tiene el orden correcto en alemán?",
        listOf("Ich gehe morgen zur Uni.", "Morgen ich gehe zur Uni.", "Zur Uni ich gehe morgen.", "Gehe ich morgen zur Uni."),
        "Ich gehe morgen zur Uni.",
    ),
)

internal fun Route.placementRoutes() {
    route("/placement") {
        get("/questions") {
            call.respond(JsonArray(PLACEMENT_QUESTIONS.map { question ->
                buildJsonObject {
                    put("id", JsonPrimitive(question.id))
                    put("prompt", JsonPrimitive(question.prompt))
                    put("options", JsonArray(question.options.map(::JsonPrimitive)))
                }
            }))
        }
        post("/evaluate") {
            val body = call.receive<JsonObject>()
            // answers: lista en el orden de las preguntas, u objeto { idDePregunta: respuesta }.
            val submitted: List<String?> = when (val answers = body["answers"]) {
                is JsonArray -> PLACEMENT_QUESTIONS.indices.map { (answers.getOrNull(it) as? JsonPrimitive)?.contentOrNull }
                is JsonObject -> PLACEMENT_QUESTIONS.map { (answers[it.id] as? JsonPrimitive)?.contentOrNull }
                null -> throw badRequest("Faltan las respuestas de evaluación.")
                else -> throw badRequest("answers debe ser un objeto o una lista.")
            }
            val correct = PLACEMENT_QUESTIONS.indices.count { submitted[it] == PLACEMENT_QUESTIONS[it].answer }
            val level = if (correct >= 2) "A2" else "A1"
            call.respond(buildJsonObject {
                put("recommendedLevel", JsonPrimitive(level))
                put("correctAnswers", JsonPrimitive(correct))
                put("totalQuestions", JsonPrimitive(PLACEMENT_QUESTIONS.size))
                put("score", JsonPrimitive(correct))
                put("total", JsonPrimitive(PLACEMENT_QUESTIONS.size))
                put("assessedAt", JsonPrimitive(Instant.now().toString()))
                put("source", JsonPrimitive("assessment"))
                put("version", JsonPrimitive(1))
                put("analysis", JsonPrimitive(
                    if (level == "A2") "Puedes continuar en A2; ya dominas algunos fundamentos."
                    else "Se recomienda comenzar en el nivel A1 para reforzar las bases.",
                ))
            })
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Mascota
// ---------------------------------------------------------------------------------------------

internal fun Route.mascotRoutes(database: UserRepository, tokens: TokenService) {
    route("/mascot") {
        get {
            val user = withDerivedStats(call.currentUser(database, tokens))
            call.respond(user.objectOrEmpty("mascot").withFields(buildJsonObject {
                put("slots", JsonArray(MASCOT_SLOTS.map(::JsonPrimitive)))
                put("availableAccessories", JsonArray(accessoryCatalog))
                put("streak", user["streak"] ?: JsonPrimitive(0))
                put("longestStreak", user["longestStreak"] ?: JsonPrimitive(0))
            }))
        }
        put("/accessories") {
            val email = tokens.authenticatedEmail(call)
            val body = call.receive<JsonObject>()
            val slot = body.string("slot")
            val accessoryId = (body["accessoryId"] as? JsonPrimitive)?.contentOrNull
            val accessory = accessoryCatalog.firstOrNull { it.stringOrNull("id") == accessoryId }
            if (slot !in MASCOT_SLOTS || (accessoryId != null && accessory?.stringOrNull("slot") != slot)) {
                throw badRequest("El accesorio no corresponde a una categoría válida.")
            }
            val updated = database.update(email) { user ->
                val mascot = user.objectOrEmpty("mascot")
                if (accessoryId != null && accessoryId !in mascot.stringList("unlockedAccessoryIds")) {
                    throw ApiException(HttpStatusCode.Forbidden, "ACCESSORY_LOCKED", "Desbloquea el accesorio antes de seleccionarlo.")
                }
                val selected = mascot.objectOrEmpty("selectedAccessories")
                    .withFields(buildJsonObject { put(slot, accessoryId?.let(::JsonPrimitive) ?: JsonNull) })
                user.withFields(buildJsonObject {
                    put("mascot", mascot.withFields(buildJsonObject { put("selectedAccessories", selected) }))
                })
            }
            call.respond(buildJsonObject { put("mascot", updated.objectOrEmpty("mascot")) })
        }
        post("/dismiss-reward") {
            val updated = database.update(tokens.authenticatedEmail(call)) { user ->
                user.withFields(buildJsonObject {
                    put("mascot", user.objectOrEmpty("mascot").withFields(buildJsonObject {
                        put("newlyUnlockedAccessoryIds", JsonArray(emptyList()))
                    }))
                })
            }
            call.respond(buildJsonObject {
                put("success", JsonPrimitive(true))
                put("mascot", updated.objectOrEmpty("mascot"))
            })
        }
    }
}

/** Endpoints básicos de Inteligencia Artificial para tutor conversacional y generación (RF-137–149). */
internal fun Route.aiRoutes(aiService: AiService = AiService()) {
    route("/ai") {
        post("/chat") {
            val body = call.receive<JsonObject>()
            val message = body.string("message")
            val level = body.stringOrNull("level") ?: "A1"
            val topic = body.stringOrNull("topic")
            val result = aiService.chat(message, level, topic)
            call.respond(HttpStatusCode.OK, buildJsonObject {
                put("reply", JsonPrimitive(result.reply))
                put("suggestions", JsonArray(result.suggestions.map(::JsonPrimitive)))
                result.grammarTip?.let { put("grammarTip", JsonPrimitive(it)) }
            })
        }
        post("/generate-exercise") {
            val body = call.receive<JsonObject>()
            val level = body.stringOrNull("level") ?: "A1"
            val topic = body.stringOrNull("topic")
            val type = body.stringOrNull("type")
            val exercise = aiService.generateExercise(level, topic, type)
            call.respond(HttpStatusCode.OK, buildJsonObject {
                put("exercise", exercise)
            })
        }
    }
}

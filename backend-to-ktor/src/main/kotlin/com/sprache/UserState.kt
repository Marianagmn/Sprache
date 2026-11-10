package com.sprache

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import java.time.Instant
import java.time.LocalDate
import java.util.Locale
import java.util.UUID
import kotlin.math.roundToInt

/** Construcción y actualización del documento JSON que representa a cada usuario. */

internal const val REVIEW_AFTER_MISTAKE_MINUTES = 10
internal const val REVIEW_AFTER_HINT_MINUTES = 240
internal val REVIEW_SUCCESS_INTERVAL_DAYS = listOf(1, 3, 7, 14, 30)

internal val CEFR_LEVELS = setOf("A1", "A2", "B1", "B2")

internal fun newUser(
    name: String,
    email: String,
    level: String,
    goal: Int,
    motivation: String?,
    timezone: String?,
    placementAssessment: JsonObject?,
): JsonObject {
    val base = buildJsonObject {
        put("id", JsonPrimitive("usr-${UUID.randomUUID()}"))
        put("schemaVersion", JsonPrimitive(USER_SCHEMA_VERSION))
        put("name", JsonPrimitive(name))
        put("email", JsonPrimitive(email))
        put("level", JsonPrimitive(level))
        placementAssessment?.let { put("placementAssessment", it) }
        put("dailyGoal", JsonPrimitive(goal))
        put("dailyGoalMinutes", JsonPrimitive(goal))
        put("motivation", JsonPrimitive(motivation?.takeIf(String::isNotBlank) ?: "Viajar"))
        put("avatar", JsonPrimitive("default"))
        put("sessions", JsonArray(emptyList()))
        put("failedWords", emptyJsonObject())
        put("wordProgress", emptyJsonObject())
        put("learningProgress", emptyLearningProgress())
        put("mascot", buildJsonObject {
            put("unlockedAccessoryIds", JsonArray(emptyList()))
            put("selectedAccessories", emptyJsonObject())
            put("newlyUnlockedAccessoryIds", JsonArray(emptyList()))
        })
        put("learningDayKeys", JsonArray(emptyList()))
        put("totalLearningDays", JsonPrimitive(0))
        put("longestStreak", JsonPrimitive(0))
        put("preferences", buildJsonObject {
            put("notificationsEnabled", JsonPrimitive(false))
            put("hapticsEnabled", JsonPrimitive(false))
            put("reduceMotion", JsonPrimitive(false))
            put("sessionMinutes", JsonNull)
            put("reviewOrder", JsonPrimitive("interleaved"))
        })
        put("timezone", JsonPrimitive(timezone ?: "UTC"))
        put("createdAt", JsonPrimitive(Instant.now().toString()))
    }
    return withDerivedStats(base)
}

private fun emptyLearningProgress() = buildJsonObject {
    put("readings", emptyJsonObject())
    put("theory", emptyJsonObject())
    put("pronunciation", emptyJsonObject())
}

/**
 * Recalcula todo lo que se deriva del historial de sesiones (tiempo, precisión, racha, XP,
 * mascota). Se aplica al guardar y también al leer, para que la racha y el objetivo de hoy
 * no queden congelados con el valor del último día de práctica.
 */
/** Versión del documento de usuario. Súbela al cambiar su forma y añade el paso en [migrateUser]. */
internal const val USER_SCHEMA_VERSION = 2

/**
 * Lleva un documento antiguo o incompleto a la forma actual sin perder datos: rellena lo que
 * falta, descarta lo que tiene un tipo imposible y marca la versión. Se aplica en cada lectura.
 */
internal fun migrateUser(user: JsonObject): JsonObject {
    if (user.intOrNull("schemaVersion") == USER_SCHEMA_VERSION) return user
    val goal = (user.intOrNull("dailyGoalMinutes") ?: user.intOrNull("dailyGoal") ?: 10).coerceIn(1, 240)
    val mascot = user.objectOrEmpty("mascot")
    val learning = user.objectOrEmpty("learningProgress")
    val defaultPreferences = buildJsonObject {
        put("notificationsEnabled", JsonPrimitive(false))
        put("hapticsEnabled", JsonPrimitive(false))
        put("reduceMotion", JsonPrimitive(false))
        put("sessionMinutes", JsonNull)
        put("reviewOrder", JsonPrimitive("interleaved"))
    }
    return user.withFields(buildJsonObject {
        put("schemaVersion", JsonPrimitive(USER_SCHEMA_VERSION))
        put("level", JsonPrimitive((user.stringOrNull("level") ?: "A1").removePrefix("Nivel ").takeIf { it in CEFR_LEVELS } ?: "A1"))
        put("dailyGoal", JsonPrimitive(goal))
        put("dailyGoalMinutes", JsonPrimitive(goal))
        put("timezone", JsonPrimitive(user.stringOrNull("timezone")?.takeIf(::isValidTimezone) ?: "UTC"))
        // Sesiones sin fecha válida no se pueden atribuir a ningún día: se descartan.
        put("sessions", JsonArray(user.objectList("sessions").filter { it.stringOrNull("completedAt")?.let { at -> runCatching { Instant.parse(at) }.isSuccess } == true }))
        put("failedWords", user.objectOrEmpty("failedWords"))
        put("wordProgress", user.objectOrEmpty("wordProgress"))
        put("learningProgress", buildJsonObject {
            listOf("readings", "theory", "pronunciation").forEach { section -> put(section, learning.objectOrEmpty(section)) }
        })
        put("mascot", buildJsonObject {
            put("unlockedAccessoryIds", JsonArray(mascot.stringList("unlockedAccessoryIds").map(::JsonPrimitive)))
            put("selectedAccessories", mascot.objectOrEmpty("selectedAccessories"))
            put("newlyUnlockedAccessoryIds", JsonArray(mascot.stringList("newlyUnlockedAccessoryIds").map(::JsonPrimitive)))
        })
        put("preferences", mergeObjects(defaultPreferences, user["preferences"] as? JsonObject))
        if (user["activeLessonProgress"] !is JsonObject) put("activeLessonProgress", JsonNull)
    })
}

internal fun withDerivedStats(storedUser: JsonObject, now: Instant = Instant.now()): JsonObject {
    val user = migrateUser(storedUser)
    val zone = userZone(user)
    val today = now.atZone(zone).toLocalDate()
    val sessions = user.objectList("sessions")
    val goal = user.intOrNull("dailyGoalMinutes") ?: user.intOrNull("dailyGoal") ?: 10
    fun JsonObject.seconds() = (intOrNull("durationSeconds") ?: 0).coerceAtLeast(0)

    val studiedSeconds = sessions.sumOf { it.seconds() }
    val todaySeconds = sessions.filter { sessionDate(it, zone) == today }.sumOf { it.seconds() }
    val totalQuestions = sessions.sumOf { it.intOrNull("totalQuestions") ?: 0 }
    val correctAnswers = sessions.sumOf { it.intOrNull("correctAnswers") ?: 0 }
    val sessionsByDay: Map<LocalDate, List<JsonObject>> = sessions
        .mapNotNull { session -> sessionDate(session, zone)?.let { it to session } }
        .groupBy({ it.first }, { it.second })
    val goalDaysReached = sessionsByDay.values.count { daySessions ->
        val dayGoal = daySessions.last().intOrNull("dailyGoalMinutes") ?: goal
        daySessions.sumOf { it.seconds() } >= dayGoal * 60
    }
    val experience = experienceSummary(sessions)

    return user
        .withFields(buildJsonObject {
            put("studiedSeconds", JsonPrimitive(studiedSeconds))
            put("studiedMinutes", JsonPrimitive(studiedSeconds / 60))
            put("todaySeconds", JsonPrimitive(todaySeconds))
            put("todayMinutes", JsonPrimitive(todaySeconds / 60))
            put("todayGoalReached", JsonPrimitive(todaySeconds >= goal * 60))
            put("totalSessions", JsonPrimitive(sessions.size))
            put("totalQuestions", JsonPrimitive(totalQuestions))
            put("correctAnswers", JsonPrimitive(correctAnswers))
            put("accuracy", JsonPrimitive(
                if (totalQuestions == 0) 0 else (correctAnswers * 100.0 / totalQuestions).roundToInt(),
            ))
            put("learnedWords", JsonPrimitive(learnedWordCount(sessions)))
            put("goalDaysReached", JsonPrimitive(goalDaysReached))
            put("goalDaysTracked", JsonPrimitive(sessionsByDay.size))
            put("xp", experience["xp"] ?: JsonPrimitive(0))
            put("xpLevel", experience["level"] ?: JsonPrimitive(1))
            put("lastActiveDate", JsonPrimitive((sessionsByDay.keys.maxOrNull() ?: today).toString()))
        })
        .withFields(deriveMascot(user, sessions, today))
}

/** Añade una sesión completada y actualiza repaso espaciado y palabras falladas. */
internal fun addCompletedSession(
    user: JsonObject,
    session: JsonObject,
    lesson: JsonObject,
    results: List<JsonObject>,
    now: Instant = Instant.now(),
): JsonObject {
    val completedSession = session.withFields(buildJsonObject {
        put("id", JsonPrimitive("session-${UUID.randomUUID()}"))
        put("dailyGoalMinutes", user["dailyGoalMinutes"] ?: user["dailyGoal"] ?: JsonPrimitive(10))
        put("learnedWords", JsonArray(results.filter { it.booleanOrNull("correct") == true }
            .mapNotNull { result ->
                val term = result.stringOrNull("term") ?: return@mapNotNull null
                buildJsonObject {
                    put("term", JsonPrimitive(term))
                    put("translation", result["translation"] ?: JsonPrimitive(""))
                }
            }))
    })
    var failedWords = user.objectOrEmpty("failedWords")
    var wordProgress = user.objectOrEmpty("wordProgress")
    val lessonQuestions = lesson.jsonArrayOf("questions")
    results.forEachIndexed { index, result ->
        val term = result.stringOrNull("term") ?: return@forEachIndexed
        val key = term.trim().lowercase(Locale.ROOT)
        val correct = result.booleanOrNull("correct") == true
        val hintUsed = result.booleanOrNull("hintUsed") == true
        val existing = wordProgress.objectOrEmpty(key)
        val correctCount = (existing.intOrNull("correctAnswers") ?: 0) + if (correct) 1 else 0
        // Misma regla que calculateNextReview en Sprache/services/spacedRepetitionService.js.
        val reviewStreak = if (correct && !hintUsed) (existing.intOrNull("reviewStreak") ?: 0).coerceAtLeast(0) + 1 else 0
        val intervalMinutes = when {
            !correct -> REVIEW_AFTER_MISTAKE_MINUTES
            hintUsed -> REVIEW_AFTER_HINT_MINUTES
            else -> REVIEW_SUCCESS_INTERVAL_DAYS[minOf(reviewStreak, REVIEW_SUCCESS_INTERVAL_DAYS.size) - 1] * 24 * 60
        }
        wordProgress = wordProgress.withFields(buildJsonObject {
            put(key, existing.withFields(buildJsonObject {
                put("term", JsonPrimitive(term))
                put("translation", result["translation"] ?: JsonPrimitive(""))
                put("correctAnswers", JsonPrimitive(correctCount))
                put("mistakes", JsonPrimitive((existing.intOrNull("mistakes") ?: 0) + if (correct) 0 else 1))
                put("hints", JsonPrimitive((existing.intOrNull("hints") ?: 0) + if (hintUsed) 1 else 0))
                put("lastPracticedAt", JsonPrimitive(now.toString()))
                put("reviewStreak", JsonPrimitive(reviewStreak))
                put("intervalMinutes", JsonPrimitive(intervalMinutes))
                put("nextReviewAt", JsonPrimitive(now.plusSeconds(intervalMinutes * 60L).toString()))
            }))
        })
        failedWords = if (correct) {
            JsonObject(failedWords - key)
        } else {
            val previous = failedWords.objectOrEmpty(key)
            failedWords.withFields(buildJsonObject {
                put(key, previous.withFields(buildJsonObject {
                    put("term", JsonPrimitive(term))
                    put("translation", result["translation"] ?: JsonPrimitive(""))
                    (lessonQuestions.getOrNull(index) as? JsonObject)?.let { put("question", it) }
                    put("mistakes", JsonPrimitive((previous.intOrNull("mistakes") ?: 0) + 1))
                    put("lastFailedAt", JsonPrimitive(now.toString()))
                }))
            })
        }
    }
    val updated = user.withFields(buildJsonObject {
        put("sessions", JsonArray(user.jsonArrayOf("sessions") + completedSession))
        put("failedWords", failedWords)
        put("wordProgress", wordProgress)
        put("activeLessonProgress", JsonNull)
    })
    return withDerivedStats(updated, now)
}

/** Borra el historial de práctica; conserva perfil, días aprendidos y accesorios. */
internal fun resetUserProgress(user: JsonObject): JsonObject {
    val mascot = user.objectOrEmpty("mascot")
    return withDerivedStats(user.withFields(buildJsonObject {
        put("sessions", JsonArray(emptyList()))
        put("wordProgress", emptyJsonObject())
        put("failedWords", emptyJsonObject())
        put("learningProgress", emptyLearningProgress())
        put("activeLessonProgress", JsonNull)
        put("mascot", mascot.withFields(buildJsonObject {
            put("newlyUnlockedAccessoryIds", JsonArray(emptyList()))
        }))
    }))
}

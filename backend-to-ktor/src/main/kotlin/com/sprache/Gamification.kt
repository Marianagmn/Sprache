package com.sprache

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.TemporalAdjusters
import java.util.Locale

/**
 * Reglas de gamificación de Sprache: experiencia, nivel de jugador, rachas, insignias,
 * retos semanales y recompensas de la mascota.
 *
 * Este archivo es la fuente de verdad en modo remoto. La app replica las mismas reglas en
 * `Sprache/services/achievementService.js` y `mascotRewardsService.js` para el modo local;
 * cualquier cambio debe hacerse en ambos lados.
 */

const val XP_PER_SESSION = 20
const val XP_PER_CORRECT_ANSWER = 10
const val XP_MAX_MINUTES_PER_SESSION = 20
const val XP_PER_LEVEL = 100

private val DEFAULT_ZONE: ZoneId = ZoneId.of("UTC")

/** Zona horaria del usuario; los días de racha y las metas se cuentan en su hora local. */
internal fun userZone(user: JsonObject): ZoneId =
    user.stringOrNull("timezone")?.let { runCatching { ZoneId.of(it) }.getOrNull() } ?: DEFAULT_ZONE

internal fun isValidTimezone(value: String): Boolean = runCatching { ZoneId.of(value) }.isSuccess

internal fun sessionDate(session: JsonObject, zone: ZoneId): LocalDate? =
    session.stringOrNull("completedAt")?.let { completedAt ->
        runCatching { Instant.parse(completedAt).atZone(zone).toLocalDate() }.getOrNull()
    }

private fun JsonObject.seconds(): Int = (intOrNull("durationSeconds") ?: 0).coerceAtLeast(0)

/** XP de una sesión: completar + aciertos + minutos dedicados (máximo 20 por sesión). */
internal fun sessionXp(session: JsonObject): Int {
    val correct = (session.intOrNull("correctAnswers") ?: 0).coerceAtLeast(0)
    val minutes = (session.seconds() / 60).coerceAtMost(XP_MAX_MINUTES_PER_SESSION)
    return XP_PER_SESSION + correct * XP_PER_CORRECT_ANSWER + minutes
}

internal fun calculateXp(sessions: List<JsonObject>): Int = sessions.sumOf(::sessionXp)

internal fun experienceSummary(sessions: List<JsonObject>): JsonObject {
    val xp = calculateXp(sessions)
    return buildJsonObject {
        put("xp", JsonPrimitive(xp))
        put("level", JsonPrimitive(xp / XP_PER_LEVEL + 1))
        put("progressToNextLevel", JsonPrimitive(xp % XP_PER_LEVEL))
        put("nextLevelXp", JsonPrimitive(XP_PER_LEVEL))
    }
}

internal fun longestStreak(sessions: List<JsonObject>, zone: ZoneId): Int {
    val dates = sessions.mapNotNull { sessionDate(it, zone) }.distinct().sorted()
    var longest = 0
    var streak = 0
    var previous: LocalDate? = null
    dates.forEach { date ->
        streak = if (previous?.plusDays(1) == date) streak + 1 else 1
        longest = maxOf(longest, streak)
        previous = date
    }
    return longest
}

/** La racha sigue viva si se practicó hoy o ayer; un día sin practicar todavía no la rompe. */
internal fun currentStreak(sessions: List<JsonObject>, today: LocalDate, zone: ZoneId): Int {
    val activeDays = sessions.mapNotNull { sessionDate(it, zone) }.toSet()
    var day = if (today in activeDays) today else today.minusDays(1)
    var streak = 0
    while (day in activeDays) {
        streak += 1
        day = day.minusDays(1)
    }
    return streak
}

private fun learnedTerms(sessions: List<JsonObject>): Set<String> = sessions.flatMap { session ->
    session.jsonArrayOf("learnedWords").mapNotNull { word ->
        when (word) {
            is JsonPrimitive -> word.contentOrNull
            is JsonObject -> word.stringOrNull("term")
            else -> null
        }?.trim()?.lowercase(Locale.ROOT)?.takeIf(String::isNotEmpty)
    }
}.toSet()

internal fun learnedWordCount(sessions: List<JsonObject>): Int = learnedTerms(sessions).size

private data class Badge(val id: String, val title: String, val description: String, val icon: String)

private val BADGES = listOf(
    Badge("first-session", "Primer paso", "Completaste tu primera práctica.", "flag"),
    Badge("ten-sessions", "Constancia", "Completaste 10 prácticas.", "ribbon"),
    Badge("practice-hour", "Tiempo bien invertido", "Acumulaste 60 minutos de práctica real.", "time"),
    Badge("ten-words", "Colección de palabras", "Acertaste al menos 10 palabras distintas.", "book"),
    Badge("perfect-session", "Todo correcto", "Lograste una práctica perfecta.", "star"),
    Badge("three-day-streak", "Tres días de práctica", "Practicaste tres días seguidos.", "flame"),
)

internal fun achievements(sessions: List<JsonObject>, zone: ZoneId): List<JsonObject> {
    val earned = mapOf(
        "first-session" to sessions.isNotEmpty(),
        "ten-sessions" to (sessions.size >= 10),
        "practice-hour" to (sessions.sumOf { it.seconds() } >= 3_600),
        "ten-words" to (learnedWordCount(sessions) >= 10),
        "perfect-session" to sessions.any {
            (it.intOrNull("totalQuestions") ?: 0) > 0 && it.intOrNull("correctAnswers") == it.intOrNull("totalQuestions")
        },
        "three-day-streak" to (longestStreak(sessions, zone) >= 3),
    )
    return BADGES.map { badge ->
        val unlocked = earned[badge.id] == true
        buildJsonObject {
            put("id", JsonPrimitive(badge.id))
            put("title", JsonPrimitive(badge.title))
            put("description", JsonPrimitive(badge.description))
            put("icon", JsonPrimitive(badge.icon))
            put("unlocked", JsonPrimitive(unlocked))
            put("earned", JsonPrimitive(unlocked))
        }
    }
}

internal fun weekStart(today: LocalDate): LocalDate = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))

private val REVIEW_ACTIVITY_IDS = setOf("spaced-review", "failed-words-review")

/**
 * Retos de la semana, personalizados con reglas simples y explicables (deben coincidir con
 * `getWeeklyChallenges` en la app):
 * - días y prácticas: un paso más que la semana anterior, entre 3 y 5 días y entre 3 y 7 prácticas;
 * - tiempo: 1,5 veces la meta diaria, entre 15 y 90 minutos;
 * - repaso: solo aparece si hay palabras por reforzar (o ya se repasó esta semana).
 * Los objetivos dependen de la semana anterior y del perfil, así que no cambian durante la semana.
 */
internal fun weeklyChallenges(
    sessions: List<JsonObject>,
    today: LocalDate,
    zone: ZoneId,
    profile: JsonObject? = null,
): List<JsonObject> {
    val monday = weekStart(today)
    fun inWeek(session: JsonObject, start: LocalDate) =
        sessionDate(session, zone)?.let { !it.isBefore(start) && it.isBefore(start.plusDays(7)) } == true
    val weekly = sessions.filter { inWeek(it, monday) }
    val previous = sessions.filter { inWeek(it, monday.minusDays(7)) }
    val dailyGoal = (profile?.intOrNull("dailyGoalMinutes") ?: profile?.intOrNull("dailyGoal") ?: 10).coerceIn(1, 240)
    val daysTarget = (previous.mapNotNull { sessionDate(it, zone) }.distinct().size + 1).coerceIn(3, 5)
    val sessionsTarget = (previous.size + 1).coerceIn(3, 7)
    val minutesTarget = ((dailyGoal * 3 + 1) / 2).coerceIn(15, 90)
    val reviewsDone = weekly.count { it.stringOrNull("activityId") in REVIEW_ACTIVITY_IDS }
    val hasWordsToReview = profile?.objectOrEmpty("failedWords")?.isNotEmpty() == true

    fun challenge(id: String, title: String, description: String, current: Int, target: Int) = buildJsonObject {
        put("id", JsonPrimitive(id))
        put("title", JsonPrimitive(title))
        put("description", JsonPrimitive(description))
        put("current", JsonPrimitive(current.coerceAtMost(target)))
        put("progress", JsonPrimitive(current.coerceAtMost(target)))
        put("target", JsonPrimitive(target))
        put("completed", JsonPrimitive(current >= target))
    }
    return listOfNotNull(
        challenge("practice-days", "Ritmo propio", "Practica en $daysTarget días distintos",
            weekly.mapNotNull { sessionDate(it, zone) }.distinct().size, daysTarget),
        challenge("completed-sessions", "Pequeños pasos", "Completa $sessionsTarget prácticas", weekly.size, sessionsTarget),
        challenge("practice-time", "Tiempo para ti", "Dedica $minutesTarget minutos a practicar",
            weekly.sumOf { it.seconds() } / 60, minutesTarget),
        challenge("new-words", "Nuevas palabras", "Aprende 5 palabras distintas", learnedWordCount(weekly), 5),
        if (hasWordsToReview || reviewsDone > 0) {
            challenge("review-words", "Segunda oportunidad", "Haz un repaso de tus palabras", reviewsDone, 1)
        } else null,
    )
}

/** Avisos de celebración: insignias y retos que pasan a estar conseguidos con la sesión nueva. */
internal fun newlyUnlockedNotices(
    before: List<JsonObject>,
    after: List<JsonObject>,
    today: LocalDate,
    zone: ZoneId,
    profile: JsonObject? = null,
): List<JsonObject> {
    fun unlockedIds(items: List<JsonObject>, flag: String) =
        items.filter { it.booleanOrNull(flag) == true }.mapNotNull { it.stringOrNull("id") }.toSet()

    val previousBadges = unlockedIds(achievements(before, zone), "unlocked")
    val badgeNotices = achievements(after, zone)
        .filter { it.booleanOrNull("unlocked") == true && it.stringOrNull("id") !in previousBadges }
        .map { badge ->
            buildJsonObject {
                put("id", JsonPrimitive("badge-${badge.string("id")}"))
                put("title", JsonPrimitive("¡Nueva insignia: ${badge.string("title")}!"))
                put("message", JsonPrimitive(badge.string("description")))
                put("icon", JsonPrimitive(badge.string("icon")))
            }
        }
    val previousChallenges = unlockedIds(weeklyChallenges(before, today, zone, profile), "completed")
    val challengeNotices = weeklyChallenges(after, today, zone, profile)
        .filter { it.booleanOrNull("completed") == true && it.stringOrNull("id") !in previousChallenges }
        .map { challenge ->
            buildJsonObject {
                put("id", JsonPrimitive("challenge-${challenge.string("id")}"))
                put("title", JsonPrimitive("¡Reto completado: ${challenge.string("title")}!"))
                put("message", JsonPrimitive("Tu constancia también merece celebrarse."))
                put("icon", JsonPrimitive("sparkles"))
            }
        }
    return badgeNotices + challengeNotices
}

internal val MASCOT_SLOTS = listOf("head", "eyes", "neck", "shirt", "back", "charm")

/** Catálogo de accesorios; debe coincidir con MASCOT_ACCESSORIES en la app. */
internal val accessoryCatalog: List<JsonObject> = listOf(
    accessory("scarf", "neck", "Pañuelo", "🧣", 1),
    accessory("glasses", "eyes", "Gafas", "👓", 3),
    accessory("bowtie", "neck", "Pajarita", "🎀", 5),
    accessory("cap", "head", "Gorra", "🧢", 7),
    accessory("sunglasses", "eyes", "Gafas de sol", "🕶️", 10),
    accessory("shirt", "shirt", "Camiseta", "👕", 14),
    accessory("backpack", "back", "Mochila", "🎒", 30),
    accessory("crown", "head", "Corona", "👑", 45),
    accessory("star", "charm", "Estrella", "⭐", 60),
)

private fun accessory(id: String, slot: String, label: String, emoji: String, days: Int) = buildJsonObject {
    put("id", JsonPrimitive(id))
    put("slot", JsonPrimitive(slot))
    put("label", JsonPrimitive(label))
    put("emoji", JsonPrimitive(emoji))
    put("streakDays", JsonPrimitive(days))
}

/**
 * Recalcula los campos derivados de la mascota y de la constancia. Los accesorios y los días
 * aprendidos nunca se pierden: descansar o reiniciar el progreso no los quita.
 */
internal fun deriveMascot(user: JsonObject, sessions: List<JsonObject>, today: LocalDate): JsonObject {
    val zone = userZone(user)
    val bestStreak = maxOf(longestStreak(sessions, zone), user.intOrNull("longestStreak") ?: 0)
    val mascot = user.objectOrEmpty("mascot")
    val knownIds = accessoryCatalog.mapNotNull { it.stringOrNull("id") }
    val previouslyUnlocked = mascot.stringList("unlockedAccessoryIds").filter { it in knownIds }
    val unlocked = accessoryCatalog.filter { item ->
        (item.intOrNull("streakDays") ?: Int.MAX_VALUE) <= bestStreak || item.stringOrNull("id") in previouslyUnlocked
    }.mapNotNull { it.stringOrNull("id") }
    val pendingNotices = (mascot.stringList("newlyUnlockedAccessoryIds") + (unlocked - previouslyUnlocked.toSet()))
        .distinct().filter { it in unlocked }
    val learningDays = (user.stringList("learningDayKeys") + sessions.mapNotNull { sessionDate(it, zone)?.toString() })
        .filter { Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(it) }.distinct().sorted()
    val streak = currentStreak(sessions, today, zone)
    return buildJsonObject {
        put("mascot", mascot.withFields(buildJsonObject {
            put("unlockedAccessoryIds", JsonArray(unlocked.map(::JsonPrimitive)))
            put("selectedAccessories", mascot.objectOrEmpty("selectedAccessories"))
            put("newlyUnlockedAccessoryIds", JsonArray(pendingNotices.map(::JsonPrimitive)))
        }))
        put("longestStreak", JsonPrimitive(bestStreak))
        put("streak", JsonPrimitive(streak))
        put("streakDays", JsonPrimitive(streak))
        put("learningDayKeys", JsonArray(learningDays.map(::JsonPrimitive)))
        put("totalLearningDays", JsonPrimitive(maxOf(user.intOrNull("totalLearningDays") ?: 0, learningDays.size)))
    }
}


/**
 * Intercala elementos de distintas categorías por turnos, respetando la prioridad dentro de cada
 * una: A1 A2 B1 A3 → A1 B1 A2 A3. Misma regla que `interleaveByCategory` en la app.
 */
internal fun <T> interleaveByCategory(items: List<T>, category: (T) -> String): List<T> {
    val groups = LinkedHashMap<String, ArrayDeque<T>>()
    items.forEach { groups.getOrPut(category(it)) { ArrayDeque() }.addLast(it) }
    val result = ArrayList<T>(items.size)
    while (groups.values.any { it.isNotEmpty() }) {
        groups.values.forEach { queue -> queue.removeFirstOrNull()?.let(result::add) }
    }
    return result
}

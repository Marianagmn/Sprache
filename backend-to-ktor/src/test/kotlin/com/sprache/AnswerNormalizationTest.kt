package com.sprache

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class AnswerNormalizationTest {
    @Test
    fun `typed answers follow the matrix shared with the app`() {
        val text = javaClass.classLoader.getResourceAsStream("answer-normalization-cases.json")!!.bufferedReader().readText()
        val cases = Json.parseToJsonElement(text).jsonObject["cases"]!!.jsonArray.map { it.jsonObject }
        assertTrue(cases.size >= 20)
        cases.forEach { case ->
            val question = buildJsonObject {
                put("type", case["type"]!!)
                put("answer", case["expected"]!!)
            }
            assertEquals(
                case["correct"]!!.jsonPrimitive.content.toBoolean(),
                isCorrectAnswer(question, case["submitted"]),
                "${case["type"]}: «${case["submitted"]!!.jsonPrimitive.content}» frente a «${case["expected"]!!.jsonPrimitive.content}» (${case["why"]!!.jsonPrimitive.content})",
            )
        }
    }

    @Test
    fun `non string and missing answers are never correct`() {
        val question = buildJsonObject {
            put("type", JsonPrimitive("dictation"))
            put("answer", JsonPrimitive("true"))
        }
        assertEquals(false, isCorrectAnswer(question, JsonPrimitive(true)))
        assertEquals(false, isCorrectAnswer(question, JsonNull))
        assertEquals(false, isCorrectAnswer(question, null))
        assertEquals(false, isCorrectAnswer(buildJsonObject { put("type", JsonPrimitive("dictation")) }, JsonPrimitive("x")))
    }

    @Test
    fun `old or damaged user documents are migrated without losing data`() {
        val legacy = buildJsonObject {
            put("email", JsonPrimitive("old@example.com"))
            put("name", JsonPrimitive("Antigua"))
            put("level", JsonPrimitive("Nivel A2"))
            put("dailyGoal", JsonPrimitive(900))
            put("timezone", JsonPrimitive("Marte/Olympus"))
            put("failedWords", JsonArray(emptyList()))
            put("preferences", buildJsonObject { put("hapticsEnabled", JsonPrimitive(true)) })
            put("mascot", buildJsonObject { put("unlockedAccessoryIds", JsonArray(listOf(JsonPrimitive("scarf")))) })
            put("sessions", JsonArray(listOf(
                buildJsonObject {
                    put("activityId", JsonPrimitive("vocabulary"))
                    put("completedAt", JsonPrimitive("2026-10-12T12:00:00Z"))
                    put("durationSeconds", JsonPrimitive(120))
                    put("correctAnswers", JsonPrimitive(3))
                    put("totalQuestions", JsonPrimitive(3))
                },
                buildJsonObject { put("activityId", JsonPrimitive("sin-fecha")) },
                JsonPrimitive("basura"),
            )))
        }
        val migrated = withDerivedStats(legacy)
        assertEquals(USER_SCHEMA_VERSION, migrated.intOrNull("schemaVersion"))
        assertEquals("A2", migrated.stringOrNull("level"))
        assertEquals(240, migrated.intOrNull("dailyGoalMinutes"))
        assertEquals("UTC", migrated.stringOrNull("timezone"))
        assertEquals(1, migrated.objectList("sessions").size)
        assertEquals(52, migrated.intOrNull("xp"))
        assertEquals(JsonObject(emptyMap()), migrated["failedWords"])
        val preferences = migrated.objectOrEmpty("preferences")
        assertEquals(true, preferences.booleanOrNull("hapticsEnabled"))
        assertEquals(false, preferences.booleanOrNull("reduceMotion"))
        assertEquals(listOf("scarf"), migrated.objectOrEmpty("mascot").stringList("unlockedAccessoryIds"))
        assertTrue(migrated.objectOrEmpty("learningProgress").containsKey("pronunciation"))
        // Un documento ya actual no se toca.
        assertEquals(migrated, migrateUser(migrated))
    }

    @Test
    fun `expired and foreign tokens are rejected and refreshed tokens work`() {
        val secret = "unit-test-secret-that-is-long-enough-123456"
        val tokens = TokenService(secret, "sprache-test", 60)
        val algorithm = com.auth0.jwt.algorithms.Algorithm.HMAC256(secret)
        fun token(issuer: String, expiresInSeconds: Long) = com.auth0.jwt.JWT.create()
            .withIssuer(issuer).withSubject("ada@example.com")
            .withExpiresAt(java.util.Date.from(java.time.Instant.now().plusSeconds(expiresInSeconds)))
            .sign(algorithm)
        assertEquals("ada@example.com", tokens.emailFromToken(tokens.issue("ada@example.com")))
        assertEquals(null, tokens.emailFromToken(token("sprache-test", -30)))
        assertEquals(null, tokens.emailFromToken(token("otro-emisor", 300)))
        assertEquals(null, tokens.emailFromToken(TokenService("otra-clave-distinta-de-mas-de-32-caracteres", "sprache-test", 60).issue("ada@example.com")))
        assertEquals(null, tokens.emailFromToken("no-es-un-jwt"))
    }

    @Test
    fun `personal weekly targets follow last week and never exceed their limits`() {
        val zone = java.time.ZoneId.of("UTC")
        val today = java.time.LocalDate.of(2026, 10, 15) // jueves; la semana empieza el lunes 12
        fun session(day: Int, activity: String = "vocabulary") = buildJsonObject {
            put("activityId", JsonPrimitive(activity))
            put("completedAt", JsonPrimitive("2026-10-%02dT12:00:00Z".format(day)))
            put("durationSeconds", JsonPrimitive(600))
        }
        fun targets(sessions: List<JsonObject>, profile: JsonObject? = null) =
            weeklyChallenges(sessions, today, zone, profile).associate { it.string("id") to it.intOrNull("target") }

        assertEquals(mapOf("practice-days" to 3, "completed-sessions" to 3, "practice-time" to 15, "new-words" to 5), targets(emptyList()))
        // Semana anterior: 4 días y 5 prácticas → un paso más, con tope de 5 días y 7 prácticas.
        val lastWeek = listOf(session(5), session(6), session(7), session(8), session(8))
        assertEquals(5, targets(lastWeek)["practice-days"])
        assertEquals(6, targets(lastWeek)["completed-sessions"])
        val busyWeek = (5..11).flatMap { listOf(session(it), session(it)) }
        assertEquals(5, targets(busyWeek)["practice-days"])
        assertEquals(7, targets(busyWeek)["completed-sessions"])
        // Los objetivos no cambian al practicar esta semana.
        assertEquals(targets(lastWeek), targets(lastWeek + session(12) + session(13)))
        fun goal(minutes: Int) = buildJsonObject { put("dailyGoalMinutes", JsonPrimitive(minutes)) }
        assertEquals(listOf(15, 15, 30, 45, 90), listOf(5, 10, 20, 30, 240).map { targets(emptyList(), goal(it))["practice-time"] })
        val withMistakes = buildJsonObject { put("failedWords", buildJsonObject { put("haus", buildJsonObject { }) }) }
        assertEquals(1, targets(emptyList(), withMistakes)["review-words"])
        assertEquals(1, targets(listOf(session(13, "spaced-review")))["review-words"])
        assertEquals(listOf("a1", "b1", "a2", "a3"), interleaveByCategory(listOf("a1", "a2", "b1", "a3")) { it.take(1) })
    }

    @Test
    fun `derived statistics stay fast with three years of history`() {
        // Referencia: 2.200 sesiones (dos al día durante tres años). Se recalcula en cada lectura del usuario.
        val start = java.time.Instant.parse("2026-10-15T12:00:00Z")
        val user = buildJsonObject {
            put("email", JsonPrimitive("carga@example.com"))
            put("schemaVersion", JsonPrimitive(USER_SCHEMA_VERSION))
            put("dailyGoalMinutes", JsonPrimitive(10))
            put("timezone", JsonPrimitive("America/Bogota"))
            put("sessions", JsonArray((0 until 2200).map { index ->
                buildJsonObject {
                    put("activityId", JsonPrimitive("vocabulary"))
                    put("completedAt", JsonPrimitive(start.minusSeconds(index / 2 * 86_400L + index % 2 * 3_600L).toString()))
                    put("durationSeconds", JsonPrimitive(300 + index % 7 * 60))
                    put("correctAnswers", JsonPrimitive(index % 4))
                    put("totalQuestions", JsonPrimitive(3))
                    put("learnedWords", JsonArray(listOf(buildJsonObject { put("term", JsonPrimitive("Wort${index % 600}")) })))
                }
            }))
        }
        repeat(5) { withDerivedStats(user, start) } // calentamiento de la JVM
        val times = (1..9).map {
            val begin = System.nanoTime()
            withDerivedStats(user, start)
            (System.nanoTime() - begin) / 1_000_000.0
        }.sorted()
        val derived = withDerivedStats(user, start)
        assertEquals(2200, derived.intOrNull("totalSessions"))
        assertEquals(1100, derived.intOrNull("streak"))
        assertTrue(times[4] < 150.0, "Mediana: ${times[4]} ms (límite 150 ms)")
    }
}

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
}

package com.sprache

import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import java.util.UUID

class ApiIntegrationTest {
    @Test
    fun `public catalog routes return seeded content and filter by level`() = withTestServer {
        val health = client.get("/api/health")
        assertEquals(HttpStatusCode.OK, health.status)

        val activities = client.get("/api/activities?level=A1")
        assertEquals(HttpStatusCode.OK, activities.status)
        val activityItems = Json.parseToJsonElement(activities.bodyAsText()).jsonArray
        assertTrue(activityItems.isNotEmpty())
        assertTrue(activityItems.all { it.jsonObject["levelCode"]?.jsonPrimitive?.content == "A1" })

        val combinedActivities = client.get("/api/activities?level=a1&category=lectura")
        assertEquals(HttpStatusCode.OK, combinedActivities.status)
        val combinedItems = Json.parseToJsonElement(combinedActivities.bodyAsText()).jsonArray
        assertTrue(combinedItems.isNotEmpty())
        assertTrue(combinedItems.all {
            it.jsonObject["levelCode"]?.jsonPrimitive?.content == "A1" &&
                it.jsonObject["category"]?.jsonPrimitive?.content == "Lectura"
        })

        val emptyActivities = client.get("/api/activities?level=A1&category=not-a-category")
        assertEquals(HttpStatusCode.OK, emptyActivities.status)
        assertTrue(Json.parseToJsonElement(emptyActivities.bodyAsText()).jsonArray.isEmpty())

        val readings = client.get("/api/readings?level=A2")
        assertEquals(HttpStatusCode.OK, readings.status)
        assertTrue(Json.parseToJsonElement(readings.bodyAsText()).jsonArray.isNotEmpty())

        val theory = client.get("/api/theory?level=B1")
        assertEquals(HttpStatusCode.OK, theory.status)
        assertTrue(Json.parseToJsonElement(theory.bodyAsText()).jsonArray.isNotEmpty())

        assertEquals(HttpStatusCode.OK, client.get("/api/lessons/vocabulary-basics").status)
        assertEquals(HttpStatusCode.NotFound, client.get("/api/lessons/not-a-lesson").status)
        assertEquals(HttpStatusCode.NotFound, client.get("/api/lessons/by-activity/not-an-activity").status)
    }

    @Test
    fun `auth protected routes persist user state across requests`() = withTestServer {
        val register = client.post("/api/auth/register") {
            jsonBody("""{"name":"Test User","email":"test-${UUID.randomUUID()}@example.com","password":"SecurePass123","initialLevel":"A1","dailyGoalMinutes":15}""")
        }
        assertEquals(HttpStatusCode.Created, register.status)
        val registerJson = Json.parseToJsonElement(register.bodyAsText()).jsonObject
        val email = registerJson["user"]!!.jsonObject["email"]!!.jsonPrimitive.content
        val token = registerJson["token"]!!.jsonPrimitive.content
        val authHeader = "Bearer $token"

        assertEquals(HttpStatusCode.Unauthorized, client.get("/api/auth/me").status)
        val me = client.get("/api/auth/me") { header(HttpHeaders.Authorization, authHeader) }
        assertEquals(HttpStatusCode.OK, me.status)

        val profile = client.put("/api/auth/profile") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody("""{"name":"Updated User","dailyGoalMinutes":20}""")
        }
        assertEquals(HttpStatusCode.OK, profile.status)
        assertTrue(profile.bodyAsText().contains("Updated User"))

        val learning = client.post("/api/progress/learning-module") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody("""{"type":"readings","moduleId":"reading-city","payload":{"completed":true,"correctQuestionIds":["city-q1"]}}""")
        }
        assertEquals(HttpStatusCode.OK, learning.status)

        val failedWord = client.post("/api/progress/failed-word") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody(
                """{"question":{"id":"city-q1","word":"hola","vocabulary":{"term":"Hallo","translation":"hola"}},"correct":false}""",
            )
        }
        assertEquals(HttpStatusCode.OK, failedWord.status)
        val failedWordsReview = client.get("/api/lessons/failed-words-review") {
            header(HttpHeaders.Authorization, authHeader)
        }
        assertTrue(failedWordsReview.bodyAsText().contains("failed-review-0-hallo"))

        val correctedWord = client.post("/api/progress/failed-word") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody(
                """{"question":{"id":"city-q1","word":"hola","vocabulary":{"term":"Hallo","translation":"hola"}},"correct":true}""",
            )
        }
        assertEquals(HttpStatusCode.OK, correctedWord.status)
        assertEquals("{}", Json.parseToJsonElement(correctedWord.bodyAsText()).jsonObject["failedWords"]!!.toString())

        val progress = client.get("/api/progress") { header(HttpHeaders.Authorization, authHeader) }
        assertEquals(HttpStatusCode.OK, progress.status)
        assertTrue(progress.bodyAsText().contains("weeklyActivity"))

        val achievements = client.get("/api/achievements") { header(HttpHeaders.Authorization, authHeader) }
        assertEquals(HttpStatusCode.OK, achievements.status)

        val mascot = client.get("/api/mascot") { header(HttpHeaders.Authorization, authHeader) }
        assertEquals(HttpStatusCode.OK, mascot.status)
        assertTrue(mascot.bodyAsText().contains("availableAccessories"))

        val review = client.get("/api/lessons/spaced-review") { header(HttpHeaders.Authorization, authHeader) }
        assertEquals(HttpStatusCode.OK, review.status)

        val failedReview = client.get("/api/lessons/failed-words-review") {
            header(HttpHeaders.Authorization, authHeader)
        }
        assertEquals(HttpStatusCode.OK, failedReview.status)

        val login = client.post("/api/auth/login") {
            jsonBody("""{"email":"$email","password":"SecurePass123"}""")
        }
        assertEquals(HttpStatusCode.OK, login.status)
        assertEquals(HttpStatusCode.Unauthorized, client.post("/api/auth/login") {
            jsonBody("""{"email":"$email","password":"wrong-password"}""")
        }.status)

        val reset = client.post("/api/progress/reset") { header(HttpHeaders.Authorization, authHeader) }
        assertEquals(HttpStatusCode.OK, reset.status)
        assertTrue(reset.bodyAsText().contains("Updated User"))
    }

    @Test
    fun `lesson completion updates progress and validates input`() = withTestServer {
        val register = client.post("/api/auth/register") {
            jsonBody("""{"name":"Learner","email":"learner-${UUID.randomUUID()}@example.com","password":"SecurePass123"}""")
        }
        val token = Json.parseToJsonElement(register.bodyAsText()).jsonObject["token"]!!.jsonPrimitive.content
        val complete = client.post("/api/lessons/vocabulary-basics/complete") {
            header(HttpHeaders.Authorization, "Bearer $token")
            header("Idempotency-Key", "complete-vocabulary-${UUID.randomUUID()}")
            jsonBody(
                """{"activityId":"vocabulary","durationSeconds":93,"answers":["Haus","Libro","Morgen"],"hintsUsed":[false,false,true]}""",
            )
        }
        assertEquals(HttpStatusCode.OK, complete.status)
        assertTrue(complete.bodyAsText().contains("\"correctAnswers\":3"))
        assertTrue(complete.bodyAsText().contains("\"xpGained\":51"))

        val progress = client.get("/api/progress") { header(HttpHeaders.Authorization, "Bearer $token") }
        assertTrue(progress.bodyAsText().contains("\"studiedMinutes\":1"))

        val idempotencyKey = "stable-completion-${UUID.randomUUID()}"
        val completionBody = """{"activityId":"vocabulary","durationSeconds":93,"answers":["Haus","Libro","Morgen"],"hintsUsed":[false,false,true]}"""
        val firstAttempt = client.post("/api/lessons/vocabulary-basics/complete") {
            header(HttpHeaders.Authorization, "Bearer $token")
            header("Idempotency-Key", idempotencyKey)
            jsonBody(completionBody)
        }
        assertEquals(HttpStatusCode.OK, firstAttempt.status)
        val repeatedAttempt = client.post("/api/lessons/vocabulary-basics/complete") {
            header(HttpHeaders.Authorization, "Bearer $token")
            header("Idempotency-Key", idempotencyKey)
            jsonBody(completionBody)
        }
        assertEquals(HttpStatusCode.OK, repeatedAttempt.status)
        assertEquals(firstAttempt.bodyAsText(), repeatedAttempt.bodyAsText())
        val progressAfterRetry = client.get("/api/progress") { header(HttpHeaders.Authorization, "Bearer $token") }
        assertTrue(progressAfterRetry.bodyAsText().contains("\"totalSessions\":2"))

        val reusedKey = client.post("/api/lessons/vocabulary-basics/complete") {
            header(HttpHeaders.Authorization, "Bearer $token")
            header("Idempotency-Key", idempotencyKey)
            jsonBody("""{"activityId":"vocabulary","durationSeconds":1,"answers":["Haus","Libro","Morgen"]}""")
        }
        assertEquals(HttpStatusCode.Conflict, reusedKey.status)

        val invalid = client.post("/api/lessons/vocabulary-basics/complete") {
            header(HttpHeaders.Authorization, "Bearer $token")
            header("Idempotency-Key", "invalid-completion-${UUID.randomUUID()}")
            jsonBody("""{"answers":["Haus"],"durationSeconds":0}""")
        }
        assertEquals(HttpStatusCode.BadRequest, invalid.status)

        val listening = client.post("/api/lessons/listening-basics/complete") {
            header(HttpHeaders.Authorization, "Bearer $token")
            header("Idempotency-Key", "listening-completion-${UUID.randomUUID()}")
            jsonBody(
                """{"durationSeconds":30,"answers":[{"0":"Thomas"},{"0":"De España"},{"0":"Una mesa para dos"}]}""",
            )
        }
        assertEquals(HttpStatusCode.OK, listening.status)
        assertTrue(listening.bodyAsText().contains("\"correctAnswers\":3"))

        val formatCases = listOf(
            "dictation-basics" to """["Guten Morgen","Ich heiße","Auf Wiedersehen"]""",
            "fill-blanks-basics" to """["Das","spreche","zur"]""",
            "word-order-basics" to """["Ich gehe heute ins Kino","Wir trinken Kaffee","Er liest ein Buch"]""",
            "write-response-basics" to """["Ich heiße","Ich komme aus","Mir geht es"]""",
        )
        formatCases.forEach { (lessonId, answers) ->
            val completion = client.post("/api/lessons/$lessonId/complete") {
                header(HttpHeaders.Authorization, "Bearer $token")
                header("Idempotency-Key", "format-$lessonId-${UUID.randomUUID()}")
                jsonBody("""{"durationSeconds":1,"answers":$answers}""")
            }
            assertEquals(HttpStatusCode.OK, completion.status, "El formato $lessonId debe completar la sesión.")
            assertTrue(completion.bodyAsText().contains("\"correctAnswers\":3"), "El formato $lessonId debe aceptar sus respuestas válidas.")
        }

        val missingIdempotencyKey = client.post("/api/lessons/vocabulary-basics/complete") {
            header(HttpHeaders.Authorization, "Bearer $token")
            jsonBody("""{"durationSeconds":1,"answers":["Haus","Libro","Morgen"]}""")
        }
        assertEquals(HttpStatusCode.BadRequest, missingIdempotencyKey.status)

        val tooLongIdempotencyKey = client.post("/api/lessons/vocabulary-basics/complete") {
            header(HttpHeaders.Authorization, "Bearer $token")
            header("Idempotency-Key", "x".repeat(129))
            jsonBody("""{"durationSeconds":1,"answers":["Haus","Libro","Morgen"]}""")
        }
        assertEquals(HttpStatusCode.BadRequest, tooLongIdempotencyKey.status)

        val placement = client.post("/api/placement/evaluate") {
            jsonBody("""{"answers":["Casa","Der","Morgen ich gehe zur Uni."]}""")
        }
        assertEquals(HttpStatusCode.OK, placement.status)
        assertTrue(placement.bodyAsText().contains("\"recommendedLevel\":\"A2\""))
        assertTrue(placement.bodyAsText().contains("\"correctAnswers\":2"))

        val placementById = client.post("/api/placement/evaluate") {
            jsonBody("""{"answers":{"placement-vocabulary":"Agua","placement-articles":"Der"}}""")
        }
        assertTrue(placementById.bodyAsText().contains("\"recommendedLevel\":\"A1\""))
        val questions = client.get("/api/placement/questions").bodyAsText()
        assertTrue(questions.contains("placement-word-order"))
        assertTrue(!questions.contains("\"answer\""), "Las preguntas no deben revelar la respuesta.")
    }

    @Test
    fun `gamification is computed by the server with the user's timezone`() = withTestServer {
        val register = client.post("/api/auth/register") {
            jsonBody("""{"name":"Gamer","email":"gamer-${UUID.randomUUID()}@example.com","password":"SecurePass123","timezone":"America/Bogota"}""")
        }
        val registered = Json.parseToJsonElement(register.bodyAsText()).jsonObject
        assertEquals("America/Bogota", registered["user"]!!.jsonObject["timezone"]!!.jsonPrimitive.content)
        val authHeader = "Bearer ${registered["token"]!!.jsonPrimitive.content}"

        // 25 minutos: el XP por tiempo se limita a 20 minutos por sesión (20 + 3*10 + 20 = 70).
        val complete = client.post("/api/lessons/vocabulary-basics/complete") {
            header(HttpHeaders.Authorization, authHeader)
            header("Idempotency-Key", "long-${UUID.randomUUID()}")
            jsonBody("""{"durationSeconds":1500,"answers":["Haus","Libro","Morgen"]}""")
        }
        assertEquals(HttpStatusCode.OK, complete.status)
        val completion = Json.parseToJsonElement(complete.bodyAsText()).jsonObject
        assertEquals(70, completion["xpGained"]!!.jsonPrimitive.content.toInt())
        val updatedUser = completion["updatedUser"]!!.jsonObject
        assertEquals(70, updatedUser["xp"]!!.jsonPrimitive.content.toInt())
        assertEquals(1, updatedUser["streak"]!!.jsonPrimitive.content.toInt())
        assertEquals(1, updatedUser["totalLearningDays"]!!.jsonPrimitive.content.toInt())
        assertEquals("true", updatedUser["todayGoalReached"]!!.jsonPrimitive.content)
        val unlocked = completion["unlockedAchievements"]!!.jsonArray.map { it.jsonObject["id"]!!.jsonPrimitive.content }
        assertTrue("badge-first-session" in unlocked && "badge-perfect-session" in unlocked, "Insignias: $unlocked")
        assertTrue("challenge-practice-time" in unlocked, "Retos: $unlocked")

        // El pañuelo se desbloquea con 1 día de racha y queda pendiente de avisar una sola vez.
        val mascot = updatedUser["mascot"]!!.jsonObject
        assertEquals(listOf("scarf"), mascot["unlockedAccessoryIds"]!!.jsonArray.map { it.jsonPrimitive.content })
        assertEquals(listOf("scarf"), mascot["newlyUnlockedAccessoryIds"]!!.jsonArray.map { it.jsonPrimitive.content })
        assertEquals(HttpStatusCode.OK, client.put("/api/mascot/accessories") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody("""{"slot":"neck","accessoryId":"scarf"}""")
        }.status)
        assertEquals(HttpStatusCode.BadRequest, client.put("/api/mascot/accessories") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody("""{"slot":"head","accessoryId":"scarf"}""")
        }.status)

        val second = client.post("/api/lessons/vocabulary-basics/complete") {
            header(HttpHeaders.Authorization, authHeader)
            header("Idempotency-Key", "second-${UUID.randomUUID()}")
            jsonBody("""{"durationSeconds":60,"answers":["Haus","Libro","Morgen"]}""")
        }
        val secondJson = Json.parseToJsonElement(second.bodyAsText()).jsonObject
        assertTrue(secondJson["unlockedAchievements"]!!.jsonArray.none {
            it.jsonObject["id"]!!.jsonPrimitive.content.startsWith("badge-")
        }, "Las insignias ya conseguidas no se anuncian de nuevo.")
        assertEquals(
            listOf("scarf"),
            secondJson["updatedUser"]!!.jsonObject["mascot"]!!.jsonObject["newlyUnlockedAccessoryIds"]!!
                .jsonArray.map { it.jsonPrimitive.content },
        )

        val progress = Json.parseToJsonElement(
            client.get("/api/progress") { header(HttpHeaders.Authorization, authHeader) }.bodyAsText(),
        ).jsonObject
        assertEquals(121, progress["xp"]!!.jsonPrimitive.content.toInt())
        assertEquals(2, progress["experience"]!!.jsonObject["level"]!!.jsonPrimitive.content.toInt())
        assertEquals("America/Bogota", progress["timezone"]!!.jsonPrimitive.content)

        // Preferencias: se validan y persisten; la duración por sesión puede volver a null.
        val preferences = client.put("/api/auth/profile") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody("""{"preferences":{"sessionMinutes":5,"hapticsEnabled":true,"desconocida":"x"}}""")
        }
        val saved = Json.parseToJsonElement(preferences.bodyAsText()).jsonObject["user"]!!.jsonObject["preferences"]!!.jsonObject
        assertEquals("5", saved["sessionMinutes"]!!.jsonPrimitive.content)
        assertEquals("true", saved["hapticsEnabled"]!!.jsonPrimitive.content)
        assertTrue("desconocida" !in saved)
        assertEquals(HttpStatusCode.BadRequest, client.put("/api/auth/profile") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody("""{"preferences":{"sessionMinutes":0}}""")
        }.status)
        assertEquals(HttpStatusCode.BadRequest, client.put("/api/auth/profile") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody("""{"timezone":"Marte/Olympus"}""")
        }.status)

        // Reiniciar conserva accesorios y días aprendidos, pero borra XP y sesiones.
        val reset = Json.parseToJsonElement(
            client.post("/api/progress/reset") { header(HttpHeaders.Authorization, authHeader) }.bodyAsText(),
        ).jsonObject["user"]!!.jsonObject
        assertEquals(0, reset["xp"]!!.jsonPrimitive.content.toInt())
        assertEquals(1, reset["totalLearningDays"]!!.jsonPrimitive.content.toInt())
        assertEquals(listOf("scarf"), reset["mascot"]!!.jsonObject["unlockedAccessoryIds"]!!.jsonArray.map { it.jsonPrimitive.content })

        assertEquals(HttpStatusCode.NotFound, client.get("/api/no-existe").status)
        assertTrue(client.get("/api/no-existe").bodyAsText().contains("NOT_FOUND"))
    }

    @Test
    fun `invalid registration and accessory selection return client errors`() = withTestServer {
        val invalid = client.post("/api/auth/register") {
            jsonBody("""{"name":"","email":"bad","password":"short"}""")
        }
        assertEquals(HttpStatusCode.BadRequest, invalid.status)
        assertTrue(invalid.bodyAsText().contains("\"error\":\"BAD_REQUEST\""))

        val register = client.post("/api/auth/register") {
            jsonBody("""{"name":"Learner","email":"learner-${UUID.randomUUID()}@example.com","password":"SecurePass123"}""")
        }
        val token = Json.parseToJsonElement(register.bodyAsText()).jsonObject["token"]!!.jsonPrimitive.content
        val lockedAccessory = client.put("/api/mascot/accessories") {
            header(HttpHeaders.Authorization, "Bearer $token")
            jsonBody("""{"slot":"neck","accessoryId":"scarf"}""")
        }
        assertEquals(HttpStatusCode.Forbidden, lockedAccessory.status)

        val unequip = client.put("/api/mascot/accessories") {
            header(HttpHeaders.Authorization, "Bearer $token")
            jsonBody("""{"slot":"neck","accessoryId":null}""")
        }
        assertEquals(HttpStatusCode.OK, unequip.status)

        val dismiss = client.post("/api/mascot/dismiss-reward") {
            header(HttpHeaders.Authorization, "Bearer $token")
        }
        assertEquals(HttpStatusCode.OK, dismiss.status)
    }

    private fun withTestServer(block: suspend io.ktor.server.testing.ApplicationTestBuilder.() -> Unit) {
        val previousUrl = System.getProperty("SPRACHE_DB_URL")
        val previousSecret = System.getProperty("JWT_SECRET")
        System.setProperty("SPRACHE_DB_URL", "jdbc:h2:mem:sprache-${UUID.randomUUID()};DB_CLOSE_DELAY=-1")
        System.setProperty("JWT_SECRET", "test-secret-with-more-than-thirty-two-characters")
        try {
            testApplication {
                application { module() }
                block()
            }
        } finally {
            if (previousUrl == null) System.clearProperty("SPRACHE_DB_URL")
            else System.setProperty("SPRACHE_DB_URL", previousUrl)
            if (previousSecret == null) System.clearProperty("JWT_SECRET")
            else System.setProperty("JWT_SECRET", previousSecret)
        }
    }

    private fun io.ktor.client.request.HttpRequestBuilder.jsonBody(body: String) {
        header(HttpHeaders.ContentType, ContentType.Application.Json.toString())
        setBody(body)
    }
}

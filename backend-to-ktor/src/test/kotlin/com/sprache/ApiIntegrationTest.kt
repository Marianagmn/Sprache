package com.sprache

import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.options
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.testing.testApplication
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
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

    @Test
    fun `every catalog activity resolves to a lesson with questions`() = withTestServer {
        val activities = Json.parseToJsonElement(client.get("/api/activities").bodyAsText()).jsonArray
        assertTrue(activities.size > 100)
        val ids = activities.map { it.jsonObject["id"]!!.jsonPrimitive.content }
        assertEquals(ids.size, ids.toSet().size, "Los IDs de actividad deben ser únicos.")
        activities.forEach { activity ->
            val id = activity.jsonObject["id"]!!.jsonPrimitive.content
            assertTrue(activity.jsonObject["lessonCount"]!!.jsonPrimitive.content.toInt() >= 1, "$id no tiene lección")
            val response = client.get("/api/lessons/by-activity/$id")
            assertEquals(HttpStatusCode.OK, response.status, "La actividad $id debe tener lección.")
            val lesson = Json.parseToJsonElement(response.bodyAsText()).jsonObject
            assertEquals(id, lesson["activityId"]!!.jsonPrimitive.content)
            assertTrue(lesson["questions"]!!.jsonArray.isNotEmpty(), "La lección de $id no tiene preguntas.")
        }
    }

    @Test
    fun `concurrent writes from several devices are all applied`() = withTestServer {
        val register = client.post("/api/auth/register") {
            jsonBody("""{"name":"Multi","email":"multi-${UUID.randomUUID()}@example.com","password":"SecurePass123"}""")
        }
        val authHeader = "Bearer ${Json.parseToJsonElement(register.bodyAsText()).jsonObject["token"]!!.jsonPrimitive.content}"
        val statuses = coroutineScope {
            (1..12).map { index ->
                async(Dispatchers.Default) {
                    if (index % 2 == 0) {
                        client.post("/api/lessons/vocabulary-basics/complete") {
                            header(HttpHeaders.Authorization, authHeader)
                            header("Idempotency-Key", "device-$index-${UUID.randomUUID()}")
                            jsonBody("""{"durationSeconds":60,"answers":["Haus","Libro","Morgen"]}""")
                        }.status
                    } else {
                        client.post("/api/progress/learning-module") {
                            header(HttpHeaders.Authorization, authHeader)
                            jsonBody("""{"type":"pronunciation","moduleId":"hallo","payload":{"playCountIncrement":1,"heard":["w$index"]}}""")
                        }.status
                    }
                }
            }.awaitAll()
        }
        assertTrue(statuses.all { it == HttpStatusCode.OK }, "Estados: $statuses")
        val user = Json.parseToJsonElement(
            client.get("/api/auth/me") { header(HttpHeaders.Authorization, authHeader) }.bodyAsText(),
        ).jsonObject["user"]!!.jsonObject
        assertEquals(6, user["sessions"]!!.jsonArray.size, "Ninguna sesión concurrente debe perderse.")
        val module = user["learningProgress"]!!.jsonObject["pronunciation"]!!.jsonObject["hallo"]!!.jsonObject
        assertEquals(6, module["playCount"]!!.jsonPrimitive.content.toInt())
        assertEquals(6, module["heard"]!!.jsonArray.size)
        assertTrue("playCountIncrement" !in module)
        assertEquals(12, user["version"]!!.jsonPrimitive.content.toInt())
    }

    @Test
    fun `spaced repetition follows the shared schedule and module progress never regresses`() = withTestServer {
        val register = client.post("/api/auth/register") {
            jsonBody("""{"name":"Review","email":"review-${UUID.randomUUID()}@example.com","password":"SecurePass123"}""")
        }
        val authHeader = "Bearer ${Json.parseToJsonElement(register.bodyAsText()).jsonObject["token"]!!.jsonPrimitive.content}"
        suspend fun complete(answers: String, hints: String): kotlinx.serialization.json.JsonObject {
            val response = client.post("/api/lessons/vocabulary-basics/complete") {
                header(HttpHeaders.Authorization, authHeader)
                header("Idempotency-Key", "review-${UUID.randomUUID()}")
                jsonBody("""{"durationSeconds":30,"answers":$answers,"hintsUsed":$hints}""")
            }
            return Json.parseToJsonElement(response.bodyAsText()).jsonObject["updatedUser"]!!.jsonObject["wordProgress"]!!.jsonObject
        }
        // Pregunta 1 correcta, 2 fallada, 3 correcta con pista.
        val first = complete("""["Haus","mal","Morgen"]""", "[false,false,true]").values.map { it.jsonObject }
        assertEquals(listOf(1440, 10, 240), first.map { it["intervalMinutes"]!!.jsonPrimitive.content.toInt() })
        assertEquals(listOf(1, 0, 0), first.map { it["reviewStreak"]!!.jsonPrimitive.content.toInt() })
        val second = complete("""["Haus","Libro","Morgen"]""", "[false,false,false]").values.map { it.jsonObject }
        assertEquals(listOf(3 * 1440, 1440, 1440), second.map { it["intervalMinutes"]!!.jsonPrimitive.content.toInt() })

        client.post("/api/progress/learning-module") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody("""{"type":"readings","moduleId":"r1","payload":{"completed":true,"correctQuestionIds":["q1"]}}""")
        }
        val merged = client.post("/api/progress/learning-module") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody("""{"type":"readings","moduleId":"r1","payload":{"completed":false,"correctQuestionIds":["q2","q1"]}}""")
        }.bodyAsText()
        val reading = Json.parseToJsonElement(merged).jsonObject["learningProgress"]!!.jsonObject["readings"]!!.jsonObject["r1"]!!.jsonObject
        assertEquals("true", reading["completed"]!!.jsonPrimitive.content)
        assertEquals(listOf("q1", "q2"), reading["correctQuestionIds"]!!.jsonArray.map { it.jsonPrimitive.content })
    }

    @Test
    fun `account deletion requires the password and removes every trace`() = withTestServer {
        val email = "delete-${UUID.randomUUID()}@example.com"
        val register = client.post("/api/auth/register") {
            jsonBody("""{"name":"Bye","email":"$email","password":"SecurePass123"}""")
        }
        val authHeader = "Bearer ${Json.parseToJsonElement(register.bodyAsText()).jsonObject["token"]!!.jsonPrimitive.content}"
        client.post("/api/lessons/vocabulary-basics/complete") {
            header(HttpHeaders.Authorization, authHeader)
            header("Idempotency-Key", "before-delete")
            jsonBody("""{"durationSeconds":30,"answers":["Haus","Libro","Morgen"]}""")
        }
        assertEquals(HttpStatusCode.Unauthorized, client.delete("/api/auth/account") { jsonBody("""{"password":"SecurePass123"}""") }.status)
        assertEquals(HttpStatusCode.Forbidden, client.delete("/api/auth/account") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody("""{"password":"wrong-password"}""")
        }.status)
        assertEquals(HttpStatusCode.OK, client.get("/api/auth/me") { header(HttpHeaders.Authorization, authHeader) }.status)

        val deleted = client.delete("/api/auth/account") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody("""{"password":"SecurePass123"}""")
        }
        assertEquals(HttpStatusCode.OK, deleted.status)
        // El token sigue siendo criptográficamente válido, pero ya no hay cuenta detrás.
        assertEquals(HttpStatusCode.Unauthorized, client.get("/api/auth/me") { header(HttpHeaders.Authorization, authHeader) }.status)
        assertEquals(HttpStatusCode.Unauthorized, client.post("/api/auth/login") {
            jsonBody("""{"email":"$email","password":"SecurePass123"}""")
        }.status)
        // El correo queda libre y la cuenta nueva empieza vacía.
        val again = client.post("/api/auth/register") {
            jsonBody("""{"name":"Again","email":"$email","password":"SecurePass123"}""")
        }
        assertEquals(HttpStatusCode.Created, again.status)
        assertTrue(Json.parseToJsonElement(again.bodyAsText()).jsonObject["user"]!!.jsonObject["sessions"]!!.jsonArray.isEmpty())
    }

    @Test
    fun `accounts and progress survive a server restart and errors never leak internals`() {
        val directory = java.nio.file.Files.createTempDirectory("sprache-h2")
        val url = "jdbc:h2:file:${directory.resolve("db")};DB_CLOSE_ON_EXIT=FALSE"
        val email = "persist-${UUID.randomUUID()}@example.com"
        try {
            withTestServer(url) {
                val register = client.post("/api/auth/register") {
                    jsonBody("""{"name":"Persist","email":"$email","password":"SecurePass123"}""")
                }
                val token = Json.parseToJsonElement(register.bodyAsText()).jsonObject["token"]!!.jsonPrimitive.content
                client.post("/api/lessons/vocabulary-basics/complete") {
                    header(HttpHeaders.Authorization, "Bearer $token")
                    header("Idempotency-Key", "persisted")
                    jsonBody("""{"durationSeconds":61,"answers":["Haus","Libro","Morgen"]}""")
                }
            }
            withTestServer(url) {
                val login = client.post("/api/auth/login") { jsonBody("""{"email":"$email","password":"SecurePass123"}""") }
                assertEquals(HttpStatusCode.OK, login.status)
                val body = login.bodyAsText()
                val user = Json.parseToJsonElement(body).jsonObject["user"]!!.jsonObject
                assertEquals(1, user["sessions"]!!.jsonArray.size)
                assertEquals(51, user["xp"]!!.jsonPrimitive.content.toInt())
                assertTrue("passwordHash" !in body && "password_hash" !in body && "\$2a\$" !in body)

                val malformed = client.post("/api/auth/login") { jsonBody("{not json") }
                assertEquals(HttpStatusCode.BadRequest, malformed.status)
                assertTrue(malformed.bodyAsText().contains("BAD_REQUEST"))
                assertTrue(!malformed.bodyAsText().contains("Exception") && !malformed.bodyAsText().contains("kotlinx"))
                val forged = client.get("/api/auth/me") { header(HttpHeaders.Authorization, "Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiIkZW1haWwifQ.") }
                assertEquals(HttpStatusCode.Unauthorized, forged.status)
            }
        } finally {
            directory.toFile().deleteRecursively()
        }
    }

    @Test
    fun `every private route rejects requests without a valid token`() = withTestServer {
        val gets = listOf("/api/auth/me", "/api/progress", "/api/achievements", "/api/mascot", "/api/lessons/spaced-review", "/api/lessons/failed-words-review")
        gets.forEach { path -> assertEquals(HttpStatusCode.Unauthorized, client.get(path).status, path) }
        val posts = listOf(
            "/api/progress/failed-word", "/api/progress/learning-module", "/api/progress/reset",
            "/api/mascot/dismiss-reward", "/api/lessons/vocabulary-basics/complete",
        )
        posts.forEach { path ->
            val response = client.post(path) {
                header(HttpHeaders.Authorization, "Bearer not-a-token")
                header("Idempotency-Key", "k")
                jsonBody("{}")
            }
            assertEquals(HttpStatusCode.Unauthorized, response.status, path)
        }
        listOf("/api/auth/profile", "/api/mascot/accessories").forEach { path ->
            assertEquals(HttpStatusCode.Unauthorized, client.put(path) { jsonBody("{}") }.status, path)
        }
    }

    @Test
    fun `lesson drafts live on the server and bound the session duration`() = withTestServer {
        val email = "draft-${UUID.randomUUID()}@example.com"
        val register = client.post("/api/auth/register") {
            jsonBody("""{"name":"Draft","email":"$email","password":"SecurePass123"}""")
        }
        val authHeader = "Bearer ${Json.parseToJsonElement(register.bodyAsText()).jsonObject["token"]!!.jsonPrimitive.content}"
        suspend fun saveDraft(body: String) = client.put("/api/lessons/draft") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody(body)
        }
        assertEquals(HttpStatusCode.Unauthorized, client.put("/api/lessons/draft") { jsonBody("""{"activityId":"vocabulary"}""") }.status)
        assertEquals(HttpStatusCode.BadRequest, saveDraft("""{"questionIndex":1}""").status)
        assertEquals(HttpStatusCode.PayloadTooLarge, saveDraft("""{"activityId":"vocabulary","blob":"${"x".repeat(70_000)}"}""").status)

        val first = Json.parseToJsonElement(
            saveDraft("""{"activityId":"vocabulary","completionId":"c1","questionIndex":0,"startedAt":"2000-01-01T00:00:00Z"}""").bodyAsText(),
        ).jsonObject["activeLessonProgress"]!!.jsonObject
        assertEquals("in_progress", first["status"]!!.jsonPrimitive.content)
        val startedAt = first["startedAt"]!!.jsonPrimitive.content
        assertTrue(!startedAt.startsWith("2000"), "El inicio lo fija el servidor, no la app.")
        val second = Json.parseToJsonElement(
            saveDraft("""{"activityId":"vocabulary","completionId":"c1","questionIndex":2,"submittedAnswers":["Haus","Libro"]}""").bodyAsText(),
        ).jsonObject["activeLessonProgress"]!!.jsonObject
        assertEquals(startedAt, second["startedAt"]!!.jsonPrimitive.content)

        // Otra sesión (otro dispositivo, o tras cerrar sesión) recibe el borrador para retomarlo.
        val login = client.post("/api/auth/login") { jsonBody("""{"email":"$email","password":"SecurePass123"}""") }
        val resumed = Json.parseToJsonElement(login.bodyAsText()).jsonObject["user"]!!.jsonObject["activeLessonProgress"]!!.jsonObject
        assertEquals("2", resumed["questionIndex"]!!.jsonPrimitive.content)

        // La lección empezó hace instantes: declarar una hora de práctica no suma una hora.
        val complete = client.post("/api/lessons/vocabulary-basics/complete") {
            header(HttpHeaders.Authorization, authHeader)
            header("Idempotency-Key", "draft-complete")
            jsonBody("""{"activityId":"vocabulary","durationSeconds":3600,"answers":["Haus","Libro","Morgen"]}""")
        }
        val completion = Json.parseToJsonElement(complete.bodyAsText()).jsonObject
        val session = completion["session"]!!.jsonObject
        assertTrue(session["durationSeconds"]!!.jsonPrimitive.content.toInt() <= 15, "Duración: ${session["durationSeconds"]}")
        assertEquals("clamped", session["durationSource"]!!.jsonPrimitive.content)
        assertEquals("completed", session["status"]!!.jsonPrimitive.content)
        assertEquals(startedAt, session["startedAt"]!!.jsonPrimitive.content)
        assertEquals("null", completion["updatedUser"]!!.jsonObject["activeLessonProgress"].toString())

        // Sin borrador se aplica el máximo por sesión.
        val long = client.post("/api/lessons/vocabulary-basics/complete") {
            header(HttpHeaders.Authorization, authHeader)
            header("Idempotency-Key", "no-draft-long")
            jsonBody("""{"durationSeconds":80000,"answers":["Haus","Libro","Morgen"]}""")
        }
        assertEquals(7200, Json.parseToJsonElement(long.bodyAsText()).jsonObject["session"]!!.jsonObject["durationSeconds"]!!.jsonPrimitive.content.toInt())

        saveDraft("""{"activityId":"vocabulary-greetings","completionId":"c2"}""")
        assertEquals(HttpStatusCode.OK, client.delete("/api/lessons/draft") { header(HttpHeaders.Authorization, authHeader) }.status)
        val me = client.get("/api/auth/me") { header(HttpHeaders.Authorization, authHeader) }.bodyAsText()
        assertEquals("null", Json.parseToJsonElement(me).jsonObject["user"]!!.jsonObject["activeLessonProgress"].toString())
    }

    @Test
    fun `retried writes are applied once and tokens can be refreshed and data exported`() = withTestServer {
        val register = client.post("/api/auth/register") {
            jsonBody("""{"name":"Retry","email":"retry-${UUID.randomUUID()}@example.com","password":"SecurePass123"}""")
        }
        val token = Json.parseToJsonElement(register.bodyAsText()).jsonObject["token"]!!.jsonPrimitive.content
        val authHeader = "Bearer $token"
        val failedWord = """{"question":{"id":"q1","vocabulary":{"term":"Hallo","translation":"hola"}},"correct":false}"""
        suspend fun fail(key: String?, body: String = failedWord) = client.post("/api/progress/failed-word") {
            header(HttpHeaders.Authorization, authHeader)
            key?.let { header("Idempotency-Key", it) }
            jsonBody(body)
        }
        val first = fail("word-1")
        val retry = fail("word-1")
        assertEquals(first.bodyAsText(), retry.bodyAsText())
        assertTrue(retry.bodyAsText().contains("\"mistakes\":1"))
        assertEquals(HttpStatusCode.Conflict, fail("word-1", failedWord.replace("Hallo", "Haus")).status)
        assertTrue(fail("word-2").bodyAsText().contains("\"mistakes\":2"))
        assertTrue(fail(null).bodyAsText().contains("\"mistakes\":3"))

        val module = """{"type":"pronunciation","moduleId":"hallo","payload":{"playCountIncrement":1}}"""
        repeat(3) {
            client.post("/api/progress/learning-module") {
                header(HttpHeaders.Authorization, authHeader)
                header("Idempotency-Key", "play-1")
                jsonBody(module)
            }
        }
        val me = Json.parseToJsonElement(client.get("/api/auth/me") { header(HttpHeaders.Authorization, authHeader) }.bodyAsText())
            .jsonObject["user"]!!.jsonObject
        assertEquals(1, me["learningProgress"]!!.jsonObject["pronunciation"]!!.jsonObject["hallo"]!!.jsonObject["playCount"]!!.jsonPrimitive.content.toInt())
        assertEquals(2, me["schemaVersion"]!!.jsonPrimitive.content.toInt())

        val refreshed = client.post("/api/auth/refresh") { header(HttpHeaders.Authorization, authHeader) }
        assertEquals(HttpStatusCode.OK, refreshed.status)
        val newToken = Json.parseToJsonElement(refreshed.bodyAsText()).jsonObject["token"]!!.jsonPrimitive.content
        assertEquals(HttpStatusCode.OK, client.get("/api/auth/me") { header(HttpHeaders.Authorization, "Bearer $newToken") }.status)
        assertEquals(HttpStatusCode.Unauthorized, client.post("/api/auth/refresh").status)

        val export = client.get("/api/auth/export") { header(HttpHeaders.Authorization, authHeader) }
        assertEquals(HttpStatusCode.OK, export.status)
        val exported = export.bodyAsText()
        assertTrue(exported.contains("sprache-export-v1") && exported.contains("\"failedWords\""))
        assertTrue(!exported.contains("passwordHash") && !exported.contains("\$2a\$"))
        assertEquals(HttpStatusCode.Unauthorized, client.get("/api/auth/export").status)
    }

    @Test
    fun `reviews are graded as shown by the app and can be interleaved or by priority`() = withTestServer {
        val register = client.post("/api/auth/register") {
            jsonBody("""{"name":"Mix","email":"mix-${UUID.randomUUID()}@example.com","password":"SecurePass123"}""")
        }
        val authHeader = "Bearer ${Json.parseToJsonElement(register.bodyAsText()).jsonObject["token"]!!.jsonPrimitive.content}"
        suspend fun fail(lessonId: String) {
            val lesson = Json.parseToJsonElement(client.get("/api/lessons/$lessonId").bodyAsText()).jsonObject
            lesson["questions"]!!.jsonArray.take(2).forEach { question ->
                client.post("/api/progress/failed-word") {
                    header(HttpHeaders.Authorization, authHeader)
                    jsonBody("""{"question":$question,"correct":false}""")
                }
            }
        }
        // Dos palabras de vocabulario y después dos de gramática: por prioridad saldrían V V G G.
        fail("vocabulary-basics")
        fail("word-order-basics")
        suspend fun reviewTerms(): List<String> = Json.parseToJsonElement(
            client.get("/api/lessons/failed-words-review") { header(HttpHeaders.Authorization, authHeader) }.bodyAsText(),
        ).jsonObject["questions"]!!.jsonArray.map { question ->
            (question.jsonObject["vocabulary"]?.jsonObject?.get("term") ?: question.jsonObject["word"])!!.jsonPrimitive.content
        }
        val interleaved = reviewTerms()
        assertEquals(4, interleaved.size)
        client.put("/api/auth/profile") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody("""{"preferences":{"reviewOrder":"priority"}}""")
        }
        val byPriority = reviewTerms()
        assertEquals(listOf(byPriority[0], byPriority[2], byPriority[1], byPriority[3]), interleaved)
        assertEquals(HttpStatusCode.BadRequest, client.put("/api/auth/profile") {
            header(HttpHeaders.Authorization, authHeader)
            jsonBody("""{"preferences":{"reviewOrder":"azar"}}""")
        }.status)

        // El reto de repaso aparece porque hay palabras por reforzar.
        suspend fun challenges() = Json.parseToJsonElement(
            client.get("/api/achievements") { header(HttpHeaders.Authorization, authHeader) }.bodyAsText(),
        ).jsonObject["weeklyChallenges"]!!.jsonArray.associate { it.jsonObject["id"]!!.jsonPrimitive.content to it.jsonObject }
        assertEquals("false", challenges()["review-words"]!!["completed"]!!.jsonPrimitive.content)

        // La app repasa solo dos palabras, en su propio orden: el servidor corrige exactamente esas.
        suspend fun completeReview(terms: String, answers: String, key: String) = client.post("/api/lessons/failed-words-review/complete") {
            header(HttpHeaders.Authorization, authHeader)
            header("Idempotency-Key", key)
            jsonBody("""{"durationSeconds":20,"reviewTerms":$terms,"answers":$answers}""")
        }
        assertEquals(HttpStatusCode.BadRequest, completeReview("""["palabra-ajena"]""", """["x"]""", "r0").status)
        val firstVocabulary = Json.parseToJsonElement(client.get("/api/lessons/vocabulary-basics").bodyAsText())
            .jsonObject["questions"]!!.jsonArray.first().jsonObject
        val vocabularyTerm = (firstVocabulary["vocabulary"]?.jsonObject?.get("term") ?: firstVocabulary["word"])!!.jsonPrimitive.content
        val done = completeReview(
            """["ins Kino gehen","$vocabularyTerm"]""",
            """["Ich gehe heute ins Kino","${firstVocabulary["answer"]!!.jsonPrimitive.content}"]""",
            "r1",
        )
        assertEquals(HttpStatusCode.OK, done.status, done.bodyAsText())
        val completion = Json.parseToJsonElement(done.bodyAsText()).jsonObject
        assertEquals(2, completion["session"]!!.jsonObject["correctAnswers"]!!.jsonPrimitive.content.toInt())
        assertEquals(2, completion["updatedUser"]!!.jsonObject["failedWords"]!!.jsonObject.size)
        assertTrue(completion["unlockedAchievements"]!!.jsonArray.any { it.jsonObject["id"]!!.jsonPrimitive.content == "challenge-review-words" })
        assertEquals("true", challenges()["review-words"]!!["completed"]!!.jsonPrimitive.content)
    }

    @Test
    fun `weekly challenges adapt to the daily goal and to last week`() = withTestServer {
        val register = client.post("/api/auth/register") {
            jsonBody("""{"name":"Reto","email":"reto-${UUID.randomUUID()}@example.com","password":"SecurePass123","dailyGoalMinutes":30}""")
        }
        val authHeader = "Bearer ${Json.parseToJsonElement(register.bodyAsText()).jsonObject["token"]!!.jsonPrimitive.content}"
        val targets = Json.parseToJsonElement(
            client.get("/api/achievements") { header(HttpHeaders.Authorization, authHeader) }.bodyAsText(),
        ).jsonObject["weeklyChallenges"]!!.jsonArray.associate {
            it.jsonObject["id"]!!.jsonPrimitive.content to it.jsonObject["target"]!!.jsonPrimitive.content.toInt()
        }
        assertEquals(mapOf("practice-days" to 3, "completed-sessions" to 3, "practice-time" to 45, "new-words" to 5), targets)
    }

    @Test
    fun `recuperacion de cuenta genera token y permite cambiar la contrasena (RF-023)`() = withTestServer {
        val register = client.post("/api/auth/register") {
            jsonBody("""{"name":"Recovery","email":"rec@example.com","password":"old-password-123","level":"A1","dailyGoalMinutes":10}""")
        }
        assertEquals(HttpStatusCode.Created, register.status)

        // Solicita recuperación
        val forgot = client.post("/api/auth/forgot-password") {
            jsonBody("""{"email":"rec@example.com"}""")
        }
        assertEquals(HttpStatusCode.OK, forgot.status)
        val token = Json.parseToJsonElement(forgot.bodyAsText()).jsonObject["resetToken"]!!.jsonPrimitive.content
        assertTrue(token.isNotEmpty())

        // Restablece contraseña
        val reset = client.post("/api/auth/reset-password") {
            jsonBody("""{"email":"rec@example.com","token":"$token","newPassword":"new-password-456"}""")
        }
        assertEquals(HttpStatusCode.OK, reset.status)

        // Login con contraseña anterior falla
        val oldLogin = client.post("/api/auth/login") {
            jsonBody("""{"email":"rec@example.com","password":"old-password-123"}""")
        }
        assertEquals(HttpStatusCode.Unauthorized, oldLogin.status)

        // Login con nueva contraseña funciona
        val newLogin = client.post("/api/auth/login") {
            jsonBody("""{"email":"rec@example.com","password":"new-password-456"}""")
        }
        assertEquals(HttpStatusCode.OK, newLogin.status)
    }

    @Test
    fun `tutor de IA responde y genera ejercicios adaptados al nivel (RF-137-149)`() = withTestServer {
        // Chat con tutor en A1
        val chatA1 = client.post("/api/ai/chat") {
            jsonBody("""{"message":"Hallo, ich lerne Deutsch!","level":"A1"}""")
        }
        assertEquals(HttpStatusCode.OK, chatA1.status)
        val chatBody = Json.parseToJsonElement(chatA1.bodyAsText()).jsonObject
        assertTrue(chatBody["reply"]!!.jsonPrimitive.content.contains("Hallo"))
        assertTrue(chatBody["suggestions"]!!.jsonArray.isNotEmpty())

        // Consulta gramatical sobre acusativo
        val grammar = client.post("/api/ai/chat") {
            jsonBody("""{"message":"¿Cómo funciona el acusativo?","level":"A2"}""")
        }
        assertEquals(HttpStatusCode.OK, grammar.status)
        val grammarBody = Json.parseToJsonElement(grammar.bodyAsText()).jsonObject
        assertTrue(grammarBody["reply"]!!.jsonPrimitive.content.contains("Akkusativ"))
        assertEquals("Regla de oro: der -> den en acusativo. Die y das no cambian.", grammarBody["grammarTip"]!!.jsonPrimitive.content)

        // Generación de ejercicio
        val exercise = client.post("/api/ai/generate-exercise") {
            jsonBody("""{"level":"A1","topic":"saludos"}""")
        }
        assertEquals(HttpStatusCode.OK, exercise.status)
        val exObj = Json.parseToJsonElement(exercise.bodyAsText()).jsonObject["exercise"]!!.jsonObject
        assertEquals("multiple-choice", exObj["type"]!!.jsonPrimitive.content)
        assertEquals("A1", exObj["level"]!!.jsonPrimitive.content)
        assertTrue(exObj["options"]!!.jsonArray.size >= 3)
    }

    @Test
    fun `production mode requires https explicit origins and a real secret`() {
        fun withProperties(vararg pairs: Pair<String, String?>, block: () -> Unit) {
            val previous = pairs.map { it.first to System.getProperty(it.first) }
            pairs.forEach { (key, value) -> if (value == null) System.clearProperty(key) else System.setProperty(key, value) }
            try { block() } finally {
                previous.forEach { (key, value) -> if (value == null) System.clearProperty(key) else System.setProperty(key, value) }
            }
        }
        withProperties("SPRACHE_ENV" to "production", "CORS_ORIGINS" to "app.sprache.example") {
            withTestServer {
                // Sin la marca de HTTPS del proxy, nada salvo la comprobación de salud responde.
                val plain = client.post("/api/auth/login") { jsonBody("""{"email":"a@b.co","password":"SecurePass123"}""") }
                assertEquals(HttpStatusCode.Forbidden, plain.status)
                assertTrue(plain.bodyAsText().contains("HTTPS_REQUIRED"))
                assertEquals(HttpStatusCode.Forbidden, client.get("/api/activities") { header("X-Forwarded-Proto", "http") }.status)
                assertEquals(HttpStatusCode.OK, client.get("/api/health").status)

                val secure = client.get("/api/activities?level=A1") { header("X-Forwarded-Proto", "https") }
                assertEquals(HttpStatusCode.OK, secure.status)
                assertTrue(secure.headers["Strict-Transport-Security"]!!.startsWith("max-age="))
                assertEquals("nosniff", secure.headers["X-Content-Type-Options"])
                assertEquals("no-store", secure.headers["Cache-Control"])

                // Solo el origen configurado, y solo por https, puede llamar desde un navegador.
                suspend fun preflight(origin: String) = client.options("/api/auth/login") {
                    header("X-Forwarded-Proto", "https")
                    header(HttpHeaders.Origin, origin)
                    header(HttpHeaders.AccessControlRequestMethod, "POST")
                }
                assertEquals("https://app.sprache.example", preflight("https://app.sprache.example").headers[HttpHeaders.AccessControlAllowOrigin])
                assertEquals(HttpStatusCode.Forbidden, preflight("http://app.sprache.example").status)
                assertEquals(HttpStatusCode.Forbidden, preflight("http://localhost:8081").status)
            }
        }
        // Falta CORS_ORIGINS o el secreto: el servidor no arranca en producción.
        withProperties("SPRACHE_ENV" to "production", "CORS_ORIGINS" to null) {
            assertTrue(runCatching { withTestServer { client.get("/api/health") } }.isFailure)
        }
        withProperties("SPRACHE_ENV" to "production", "CORS_ORIGINS" to "app.sprache.example") {
            val secret = System.getProperty("JWT_SECRET")
            assertTrue(runCatching { withTestServer(jwtSecret = null) { client.get("/api/health") } }.isFailure)
            assertTrue(runCatching { withTestServer(jwtSecret = "corto") { client.get("/api/health") } }.isFailure)
            assertEquals(secret, System.getProperty("JWT_SECRET"))
        }
    }

    @Test
    fun `failed writes leave no partial state and logs never contain secrets`() {
        val logger = org.slf4j.LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME) as ch.qos.logback.classic.Logger
        val captured = ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent>().apply { start() }
        logger.addAppender(captured)
        val email = "rollback-${UUID.randomUUID()}@example.com"
        val password = "Geheim-Passwort-4711"
        var token = ""
        try {
            withTestServer {
                val register = client.post("/api/auth/register") { jsonBody("""{"name":"Rollback","email":"$email","password":"$password"}""") }
                token = Json.parseToJsonElement(register.bodyAsText()).jsonObject["token"]!!.jsonPrimitive.content
                val authHeader = "Bearer $token"
                suspend fun me() = Json.parseToJsonElement(
                    client.get("/api/auth/me") { header(HttpHeaders.Authorization, authHeader) }.bodyAsText(),
                ).jsonObject["user"]!!.jsonObject
                val before = me()

                // Una escritura rechazada a mitad (ajuste válido + ajuste inválido) no guarda nada.
                assertEquals(HttpStatusCode.BadRequest, client.put("/api/auth/profile") {
                    header(HttpHeaders.Authorization, authHeader)
                    jsonBody("""{"name":"Cambiado","dailyGoalMinutes":20,"preferences":{"hapticsEnabled":true,"sessionMinutes":999}}""")
                }.status)
                // Una finalización inválida no consume su clave: el reintento corregido con la misma clave funciona.
                suspend fun complete(body: String) = client.post("/api/lessons/vocabulary-basics/complete") {
                    header(HttpHeaders.Authorization, authHeader)
                    header("Idempotency-Key", "rollback-key")
                    jsonBody(body)
                }
                assertEquals(HttpStatusCode.BadRequest, complete("""{"durationSeconds":10,"answers":["Haus"]}""").status)
                assertEquals(before, me())
                assertEquals(HttpStatusCode.OK, complete("""{"durationSeconds":10,"answers":["Haus","Libro","Morgen"]}""").status)
                assertEquals(1, me()["sessions"]!!.jsonArray.size)

                client.post("/api/auth/login") { jsonBody("""{"email":"$email","password":"otra-$password"}""") }
                client.get("/api/auth/me") { header(HttpHeaders.Authorization, "Bearer $token-manipulado") }
                client.post("/api/auth/login") { jsonBody("{json roto $password") }
            }
        } finally {
            logger.detachAppender(captured)
        }
        val logs = captured.list.joinToString("\n") { event ->
            event.formattedMessage + (event.throwableProxy?.let { " ${it.className}: ${it.message}" } ?: "")
        }
        assertTrue(logs.contains("/api/auth/login"), "Las peticiones sí quedan registradas.")
        listOf(password, token, email, "\$2a\$").forEach { secret ->
            assertTrue(secret.isNotEmpty() && !logs.contains(secret), "Los logs no deben contener datos sensibles: ${secret.take(6)}…")
        }
    }

    @Test
    fun `health reports the database in use and accounts migrate between stores intact`() {
        withTestServer {
            assertTrue(client.get("/api/health").bodyAsText().contains("\"database\":\"h2\""))
        }
        val source = UserDatabase("jdbc:h2:mem:migration-source-${UUID.randomUUID()};DB_CLOSE_DELAY=-1", "sa", "").apply { initialize() }
        val target = UserDatabase("jdbc:h2:mem:migration-target-${UUID.randomUUID()};DB_CLOSE_DELAY=-1", "sa", "").apply { initialize() }
        fun user(email: String, sessions: Int) = Json.parseToJsonElement(
            """{"email":"$email","name":"Migrada","sessions":[${(1..sessions).joinToString(",") { """{"id":"s$it","completedAt":"2026-10-0${it}T12:00:00Z","durationSeconds":60}""" }}],"mascot":{"unlockedAccessoryIds":["scarf"]}}""",
        ).jsonObject
        source.create("ana@example.com", "hash-ana", user("ana@example.com", 3))
        source.create("otto@example.com", "hash-otto", user("otto@example.com", 0))
        target.create("otto@example.com", "hash-distinto", user("otto@example.com", 1))

        val result = migrateUsers(source, target)
        assertEquals(listOf("ana@example.com"), result.migrated)
        assertEquals(listOf("otto@example.com"), result.alreadyPresent)
        val ana = target.findByEmail("ana@example.com")!!
        assertEquals("hash-ana", ana.passwordHash)
        assertEquals(3, ana.user["sessions"]!!.jsonArray.size)
        assertEquals(source.findByEmail("ana@example.com")!!.user, ana.user)
        // Lo que ya estaba en el destino no se pisa, y repetir la migración no duplica nada.
        assertEquals("hash-distinto", target.findByEmail("otto@example.com")!!.passwordHash)
        assertEquals(emptyList(), migrateUsers(source, target).migrated)
        assertEquals(2, target.allRecords().size)
    }

    @Test
    fun `password recovery does not reveal accounts or hand codes to strangers`() {
        val email = "recupera-${UUID.randomUUID()}@example.com"
        withTestServer {
            client.post("/api/auth/register") { jsonBody("""{"name":"Recupera","email":"$email","password":"ClaveVieja123"}""") }
            suspend fun forgot(address: String) = client.post("/api/auth/forgot-password") { jsonBody("""{"email":"$address"}""") }
            suspend fun reset(code: String, password: String) = client.post("/api/auth/reset-password") {
                jsonBody("""{"email":"$email","token":"$code","newPassword":"$password"}""")
            }
            // Misma forma de respuesta con cuenta o sin ella: no hay forma de saber qué correos existen.
            val known = forgot(email)
            val unknown = forgot("nadie-${UUID.randomUUID()}@example.com")
            assertEquals(HttpStatusCode.OK, known.status)
            assertEquals(HttpStatusCode.OK, unknown.status)
            val knownJson = Json.parseToJsonElement(known.bodyAsText()).jsonObject
            val unknownJson = Json.parseToJsonElement(unknown.bodyAsText()).jsonObject
            assertEquals(knownJson.keys, unknownJson.keys)
            assertEquals(knownJson["message"], unknownJson["message"])
            val code = knownJson["resetToken"]!!.jsonPrimitive.content

            // Un código ajeno o inventado no sirve, y tras 5 fallos el verdadero también se anula.
            repeat(5) { assertEquals(HttpStatusCode.BadRequest, reset("AAAAAAAA", "ClaveNueva123").status) }
            assertEquals(HttpStatusCode.BadRequest, reset(code, "ClaveNueva123").status)

            // Código nuevo: la contraseña débil se rechaza sin gastar el código; con una válida se cambia.
            val fresh = Json.parseToJsonElement(forgot(email).bodyAsText()).jsonObject["resetToken"]!!.jsonPrimitive.content
            assertEquals(HttpStatusCode.BadRequest, reset(fresh, "corta").status)
            assertEquals(HttpStatusCode.OK, reset(fresh, "ClaveNueva123").status)
            assertEquals(HttpStatusCode.BadRequest, reset(fresh, "OtraClave123").status, "El código solo sirve una vez.")
            assertEquals(HttpStatusCode.Unauthorized, client.post("/api/auth/login") {
                jsonBody("""{"email":"$email","password":"ClaveVieja123"}""")
            }.status)
            assertEquals(HttpStatusCode.OK, client.post("/api/auth/login") {
                jsonBody("""{"email":"$email","password":"ClaveNueva123"}""")
            }.status)
        }
        // En producción no hay servicio de correo: no se emite ningún código a quien lo pide.
        val previous = System.getProperty("SPRACHE_ENV")
        val previousCors = System.getProperty("CORS_ORIGINS")
        System.setProperty("SPRACHE_ENV", "production")
        System.setProperty("CORS_ORIGINS", "app.sprache.example")
        try {
            withTestServer {
                val response = client.post("/api/auth/forgot-password") {
                    header("X-Forwarded-Proto", "https")
                    jsonBody("""{"email":"$email"}""")
                }
                assertEquals(HttpStatusCode.ServiceUnavailable, response.status)
                assertTrue(!response.bodyAsText().contains("resetToken"))
            }
        } finally {
            if (previous == null) System.clearProperty("SPRACHE_ENV") else System.setProperty("SPRACHE_ENV", previous)
            if (previousCors == null) System.clearProperty("CORS_ORIGINS") else System.setProperty("CORS_ORIGINS", previousCors)
        }
    }

    private fun withTestServer(
        databaseUrl: String = "jdbc:h2:mem:sprache-${UUID.randomUUID()};DB_CLOSE_DELAY=-1",
        jwtSecret: String? = "test-secret-with-more-than-thirty-two-characters",
        block: suspend io.ktor.server.testing.ApplicationTestBuilder.() -> Unit,
    ) {
        // Los tests nunca deben tocar Firestore aunque exista un .env con FIREBASE_PROJECT_ID: se fuerza H2 en memoria.
        val previousProvider = System.getProperty("SPRACHE_DATABASE_PROVIDER")
        System.setProperty("SPRACHE_DATABASE_PROVIDER", "h2")
        val previousUrl = System.getProperty("SPRACHE_DB_URL")
        val previousSecret = System.getProperty("JWT_SECRET")
        System.setProperty("SPRACHE_DB_URL", databaseUrl)
        if (jwtSecret == null) System.clearProperty("JWT_SECRET") else System.setProperty("JWT_SECRET", jwtSecret)
        try {
            testApplication {
                application { module() }
                block()
            }
        } finally {
            if (previousProvider == null) System.clearProperty("SPRACHE_DATABASE_PROVIDER")
            else System.setProperty("SPRACHE_DATABASE_PROVIDER", previousProvider)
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

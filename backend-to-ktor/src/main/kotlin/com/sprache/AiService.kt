package com.sprache

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import java.util.Locale

/**
 * Servicio básico de Tutor Conversacional y Generación de Ejercicios con IA (RF-137–149).
 * Provee respuestas pedagógicas estructuradas adaptadas al nivel CEFR del usuario (A1–B2),
 * explicaciones gramaticales y generación interactiva de ejercicios.
 */
class AiService {

    data class TutorResponse(
        val reply: String,
        val suggestions: List<String>,
        val grammarTip: String? = null,
    )

    fun chat(message: String, level: String, topic: String? = null): TutorResponse {
        val query = message.trim().lowercase(Locale.ROOT)
        val cleanLevel = level.replace("Nivel ", "").trim().uppercase(Locale.ROOT).ifEmpty { "A1" }

        // 1. Consultas gramaticales
        if (query.contains("acusativo") || query.contains("akkusativ")) {
            return TutorResponse(
                reply = "Im Deutschen markiert der Akkusativ das direkte Objekt (¿qué o a quién?). Solo el artículo masculino cambia: der -> den, ein -> einen. Por ejemplo: «Ich habe einen Hund» (masculino) vs. «Ich habe ein Buch» (neutro).",
                suggestions = listOf("¿Me das un ejemplo con femenino?", "¿Cuál es la diferencia con el dativo?", "Quiero practicar un ejercicio"),
                grammarTip = "Regla de oro: der -> den en acusativo. Die y das no cambian.",
            )
        }

        if (query.contains("dativo") || query.contains("dativ")) {
            return TutorResponse(
                reply = "Der Dativ markiert das indirekte Objekt (¿a quién le beneficia/perjudica la acción?) o acompaña a preposiciones como aus, bei, mit, nach, seit, von, zu. Los artículos cambian a: dem (masculino/neutro), der (femenino) y den + -n (plural). Ejemplo: «Ich helfe dem Mann».",
                suggestions = listOf("¿Qué preposiciones usan siempre dativo?", "Ponme un ejercicio de dativo", "Explícame Wechselpräpositionen"),
                grammarTip = "Preposiciones fijas con dativo: aus, bei, mit, nach, seit, von, zu.",
            )
        }

        if (query.contains("perfekt") || query.contains("pasado")) {
            return TutorResponse(
                reply = "Das Perfekt ist die häufigste Vergangenheitsform im gesprochenen Deutsch. Es se forma con «haben» o «sein» en presente + el participio II al final de la frase. Ejemplo: «Ich habe Deutsch gelernt» o «Ich bin nach Berlin gefahren» (con verbos de movimiento o cambio de estado).",
                suggestions = listOf("¿Cuándo se usa sein en Perfekt?", "¿Cómo se forman los verbos regulares?", "Quiero un ejercicio"),
                grammarTip = "El verbo auxiliar (haben/sein) va en la posición 2 y el participio al final absoluto.",
            )
        }

        if (query.contains("cómo se dice") || query.contains("como se dice") || query.contains("tradu")) {
            val term = message.replace(Regex("(?i).*cómo se dice\\s+[\"']?([^\"'?.!]+)[\"']?.*"), "$1").trim()
            return TutorResponse(
                reply = "Para decir «$term» en alemán usamos la palabra correspondiente según el contexto. Recuerda siempre aprender los sustantivos con su artículo (der/die/das) y su plural.",
                suggestions = listOf("¿Cuál es el plural?", "Dame una frase de ejemplo", "¿Qué género tiene?"),
                grammarTip = "En alemán todos los sustantivos se escriben con mayúscula inicial.",
            )
        }

        // 2. Saludos e iniciación de conversación según CEFR
        if (query.contains("hallo") || query.contains("guten") || query.contains("hola") || query.contains("hi")) {
            return when (cleanLevel) {
                "A1" -> TutorResponse(
                    reply = "Hallo! Schön, dich kennenzulernen. Ich bin dein KI-Tutor für Deutsch. Wie geht es dir heute?",
                    suggestions = listOf("Mir geht es gut, danke!", "Wie heißt du?", "Ich lerne Deutsch"),
                    grammarTip = "En A1 recuerda responder: «Mir geht es gut» (Dativ).",
                )
                "A2" -> TutorResponse(
                    reply = "Guten Tag! Freut mich sehr, wieder mit dir Deutsch zu üben. Wie war dein Tag bisher? Was hast du heute Schönes gemacht?",
                    suggestions = listOf("Heute habe ich gearbeitet.", "Ich war im Park spazieren.", "Ich habe heute Deutsch gelernt."),
                    grammarTip = "Practica la estructura en pasado con Perfekt (habe gemacht / war).",
                )
                "B1" -> TutorResponse(
                    reply = "Hallo! Schön, dass du da bist. Heute können wir über interessante Themen diskutieren: Freizeit, Arbeit oder Zukunftspläne. Worüber möchtest du sprechen?",
                    suggestions = listOf("Über meine Pläne für das Wochenende", "Über nachhaltige Mobilität in der Stadt", "Über die Arbeitswelt"),
                    grammarTip = "Usa conectores como «weil», «obwohl» y «dass» con el verbo al final.",
                )
                else -> TutorResponse(
                    reply = "Guten Tag! Willkommen zurück. Als B2-Lernender kannst du hier komplexe Diskussionen führen, Argumente abwägen und deinen Wortschatz verfeinern. Welches Thema interessiert dich heute?",
                    suggestions = listOf("Digitalisierung und Datenschutz", "Herausforderungen der Energiewende", "Wandel der modernen Arbeitswelt"),
                    grammarTip = "Aplica construcciones de Konjunktiv II y pasiva para matizar tus opiniones.",
                )
            }
        }

        // 3. Juego de rol / Situación comunicativa (Café, compras, restaurante, tren)
        if (query.contains("café") || query.contains("kaffee") || query.contains("restaurant") || query.contains("pedir")) {
            return TutorResponse(
                reply = "Guten Tag! Willkommen im Café Sprache. Was darf ich Ihnen bringen? Wir haben frischen Kaffee, Kuchen und verschiedene Teesorten.",
                suggestions = listOf("Ich möchte einen Kaffee bitte.", "Haben Sie auch Apfelkuchen?", "Was kostet der Kaffee?"),
                grammarTip = "«Ich möchte...» es una forma amable y educada de pedir en restaurantes.",
            )
        }

        // 4. Respuesta pedagógica estándar adaptada al nivel
        return when (cleanLevel) {
            "A1" -> TutorResponse(
                reply = "Das ist ein guter Satz! Du machst Fortschritte beim Deutschlernen. Möchtest du neue Wörter lernen oder einen Satz üben?",
                suggestions = listOf("Quiero aprender palabras de comida", "Explícame los artículos der/die/das", "Hazme una pregunta en alemán"),
            )
            "A2" -> TutorResponse(
                reply = "Sehr interessant! Dein Deutsch wird immer flüssiger. Achte bei Nebensätzen darauf, dass das Verb am Ende steht. Möchtest du eine kurze Aufgabe dazu lösen?",
                suggestions = listOf("Sí, dame un ejercicio", "¿Cómo se usa «weil»?", "Sigamos conversando"),
            )
            "B1", "B2" -> TutorResponse(
                reply = "Ein sehr interessanter Gedanke. Aus sprachlicher Sicht hast du deinen Standpunkt verständlich formuliert. Möchtest du deine Argumentation noch weiter vertiefen oder eine grammatische Struktur verfeinern?",
                suggestions = listOf("Genera un reto interactivo", "Explícame el Konjunktiv II", "Dame alternativas más formales"),
            )
            else -> TutorResponse(
                reply = "Sehr gut! Ich bin dein Deutsch-Tutor. Wie kann ich dir heute beim Lernen helfen?",
                suggestions = listOf("Practicar vocabulario", "Explicación gramatical", "Generar ejercicio"),
            )
        }
    }

    fun generateExercise(level: String, topic: String? = null, preferredType: String? = null): JsonObject {
        val cleanLevel = level.replace("Nivel ", "").trim().uppercase(Locale.ROOT).ifEmpty { "A1" }

        val type = preferredType ?: when (cleanLevel) {
            "A1" -> "multiple-choice"
            "A2" -> "word-order"
            "B1" -> "fill-blanks"
            else -> "write-response"
        }

        return when (cleanLevel) {
            "A1" -> buildJsonObject {
                put("id", JsonPrimitive("ai-ex-a1-${System.currentTimeMillis()}"))
                put("type", JsonPrimitive("multiple-choice"))
                put("level", JsonPrimitive("A1"))
                put("prompt", JsonPrimitive("¿Cómo se saluda formalmente por la mañana en alemán?"))
                put("options", JsonArray(listOf("Guten Morgen", "Gute Nacht", "Tschüss", "Auf Wiedersehen").map(::JsonPrimitive)))
                put("answer", JsonPrimitive("Guten Morgen"))
                put("explanation", JsonPrimitive("«Guten Morgen» se usa formal e informalmente desde primera hora hasta media mañana."))
                put("vocabulary", buildJsonObject {
                    put("term", JsonPrimitive("Guten Morgen"))
                    put("translation", JsonPrimitive("Buenos días"))
                })
            }
            "A2" -> buildJsonObject {
                put("id", JsonPrimitive("ai-ex-a2-${System.currentTimeMillis()}"))
                put("type", JsonPrimitive("word-order"))
                put("level", JsonPrimitive("A2"))
                put("prompt", JsonPrimitive("Ordena la frase en presente respetando la regla del verbo en posición 2:"))
                put("words", JsonArray(listOf("Heute", "trinke", "ich", "einen", "Kaffee").map(::JsonPrimitive)))
                put("answer", JsonPrimitive("Heute trinke ich einen Kaffee"))
                put("explanation", JsonPrimitive("Cuando una frase comienza con un complemento temporal (Heute), el verbo conjugado sigue en segunda posición (Inversion)."))
            }
            "B1" -> buildJsonObject {
                put("id", JsonPrimitive("ai-ex-b1-${System.currentTimeMillis()}"))
                put("type", JsonPrimitive("fill-blanks"))
                put("level", JsonPrimitive("B1"))
                put("prompt", JsonPrimitive("Completa con el conector de causa que envía el verbo al final: «Ich bleibe zu Hause, ___ es regnet.»"))
                put("sentence", JsonPrimitive("Ich bleibe zu Hause, ___ es regnet."))
                put("answer", JsonPrimitive("weil"))
                put("hint", JsonPrimitive("Significa «porque» y es una conjunción subordinante."))
                put("explanation", JsonPrimitive("«Weil» introduce una subordinada causal en la que el verbo conjugado va al final."))
            }
            else -> buildJsonObject {
                put("id", JsonPrimitive("ai-ex-b2-${System.currentTimeMillis()}"))
                put("type", JsonPrimitive("fill-blanks"))
                put("level", JsonPrimitive("B2"))
                put("prompt", JsonPrimitive("Completa con la forma adecuada de Konjunktiv II: «Wenn ich mehr Zeit hätte, ___ ich mehr reisen.»"))
                put("sentence", JsonPrimitive("Wenn ich mehr Zeit hätte, ___ ich mehr reisen."))
                put("answer", JsonPrimitive("würde"))
                put("hint", JsonPrimitive("Forma condicional de cortesía o hipótesis con infinitivo."))
                put("explanation", JsonPrimitive("«würde + Infinitiv» se utiliza en Konjunktiv II para expresar hipótesis sobre el presente o futuro."))
            }
        }
    }
}

package com.sprache

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.text.Normalizer
import java.util.Locale

/**
 * Corrección de respuestas. Debe coincidir con `Sprache/services/exerciseTypes.js`; ambos lados
 * se prueban con los mismos casos (`src/test/resources/answer-normalization-cases.json`).
 */

private val FREE_TEXT_TYPES = setOf("dictation", "fill-blanks", "write-response")
private val TRANSLITERATIONS = listOf("ä" to "ae", "ö" to "oe", "ü" to "ue", "ß" to "ss")

/** Une espacios repetidos y quita los de los extremos. */
internal fun collapseSpaces(value: String): String = value.trim().replace(Regex("\\s+"), " ")

/**
 * Texto escrito por el usuario: no importan mayúsculas, espacios sobrantes, la puntuación final,
 * el tipo de apóstrofo ni escribir ä/ö/ü/ß como ae/oe/ue/ss (teclados sin esas letras).
 */
internal fun normalizeTypedAnswer(value: String): String {
    var text = Normalizer.normalize(value, Normalizer.Form.NFC)
        .replace('’', '\'').replace('‘', '\'').replace('`', '\'').replace('´', '\'')
        .lowercase(Locale.ROOT)
    text = collapseSpaces(text).replace(Regex("[.!?¡¿,;:]+$"), "").trim()
    TRANSLITERATIONS.forEach { (letter, replacement) -> text = text.replace(letter, replacement) }
    return text
}

internal fun isCorrectAnswer(question: JsonObject, submitted: JsonElement?): Boolean {
    val type = question.stringOrNull("type") ?: "multiple-choice"
    if (type == "listening") {
        val subquestions = question.objectList("questions")
        val selected = submitted as? JsonObject
        return subquestions.isNotEmpty() && subquestions.withIndex().all { (index, subquestion) ->
            val answer = (selected?.get(index.toString()) as? JsonPrimitive)?.contentOrNull
            answer != null && answer == subquestion.stringOrNull("correctAnswer")
        }
    }
    val expected = question.stringOrNull("answer") ?: return false
    val answer = (submitted as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull ?: return false
    return when (type) {
        "write-response" -> {
            val normAnswer = normalizeTypedAnswer(answer)
            val normExpected = normalizeTypedAnswer(expected)
            normAnswer.isNotEmpty() && (normAnswer == normExpected || normAnswer.startsWith("$normExpected "))
        }
        in FREE_TEXT_TYPES -> normalizeTypedAnswer(answer).let { it.isNotEmpty() && it == normalizeTypedAnswer(expected) }
        "word-order" -> collapseSpaces(answer) == collapseSpaces(expected)
        else -> answer == expected
    }
}

package com.sprache

import io.ktor.http.HttpStatusCode
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull

/** Utilidades para trabajar con el documento JSON de cada usuario sin repetir conversiones. */

internal fun emptyJsonObject() = JsonObject(emptyMap())

internal fun JsonObject.withFields(fields: JsonObject): JsonObject {
    val merged = toMutableMap()
    fields.forEach { (key, value) -> merged[key] = value }
    return JsonObject(merged)
}

internal fun mergeObjects(base: JsonObject?, updates: JsonObject?): JsonObject {
    if (updates == null) return base ?: emptyJsonObject()
    return (base ?: emptyJsonObject()).withFields(updates)
}

internal fun JsonObject.string(key: String): String = stringOrNull(key)
    ?: throw ApiException(HttpStatusCode.BadRequest, "BAD_REQUEST", "$key es obligatorio.")

internal fun JsonObject.stringOrNull(key: String): String? =
    (this[key] as? JsonPrimitive)?.contentOrNull

internal fun JsonObject.intOrNull(key: String): Int? =
    (this[key] as? JsonPrimitive)?.contentOrNull?.toIntOrNull()

internal fun JsonObject.booleanOrNull(key: String): Boolean? =
    (this[key] as? JsonPrimitive)?.booleanOrNull

internal fun JsonObject.nestedString(parent: String, child: String): String? =
    (this[parent] as? JsonObject)?.stringOrNull(child)

internal fun JsonObject.objectOrEmpty(key: String): JsonObject = this[key] as? JsonObject ?: emptyJsonObject()

internal fun JsonObject.jsonArrayOf(key: String): JsonArray = this[key] as? JsonArray ?: JsonArray(emptyList())

internal fun JsonObject.objectList(key: String): List<JsonObject> = jsonArrayOf(key).mapNotNull { it as? JsonObject }

internal fun JsonObject.stringList(key: String): List<String> =
    jsonArrayOf(key).mapNotNull { (it as? JsonPrimitive)?.contentOrNull }

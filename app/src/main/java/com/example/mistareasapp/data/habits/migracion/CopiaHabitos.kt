package com.example.mistareasapp.data.habits.migracion

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

const val VERSION_COPIA = 2

/**
 * Copia de las 7 tablas con las columnas de Room. Mantiene «modulo» y los nombres de tabla
 * que entiende la restauración de hábitos que ya tenía la app.
 */
fun construirCopia(datos: DatosLocales, creado: String): String {
    val copia = LinkedHashMap<String, JsonElement>()
    copia["modulo"] = JsonPrimitive("habitos")
    copia["version"] = JsonPrimitive(VERSION_COPIA)
    copia["creado"] = JsonPrimitive(creado)
    copia["filas"] = JsonObject(TablaHabitos.entries.associate { it.local to JsonPrimitive(datos[it.local].orEmpty().size) })
    TablaHabitos.entries.forEach { tabla ->
        copia[tabla.local] = JsonArray(datos[tabla.local].orEmpty().map { fila ->
            JsonObject(fila.mapValues { (_, valor) ->
                when (valor) {
                    null -> JsonNull
                    is Number -> JsonPrimitive(valor)
                    else -> JsonPrimitive(valor.toString())
                }
            })
        })
    }
    return JsonObject(copia).toString()
}

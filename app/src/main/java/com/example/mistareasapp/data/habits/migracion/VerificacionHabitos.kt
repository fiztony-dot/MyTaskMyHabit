package com.example.mistareasapp.data.habits.migracion

import kotlin.math.abs
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull

private fun JsonObject.primitivo(campo: String) = this[campo] as? JsonPrimitive

private data class Resumen(
    val dias: Int,
    val completados: Int,
    val suma: Long,
    val sumaDecimal: Double,
    val primera: String?,
    val ultima: String?
)

private fun resumen(filas: List<JsonObject>): Resumen {
    val fechas = filas.mapNotNull { it.primitivo("fecha")?.content }
    return Resumen(
        dias = filas.size,
        completados = filas.count { it.primitivo("completado")?.booleanOrNull == true },
        suma = filas.sumOf { it.primitivo("valor_progreso")?.longOrNull ?: 0L },
        sumaDecimal = filas.sumOf { it.primitivo("valor_decimal")?.doubleOrNull ?: 0.0 },
        primera = fechas.minOrNull(),
        ultima = fechas.maxOrNull()
    )
}

/**
 * Compara lo que debería haber en el servidor con lo leído de él.
 * [servidor] se indexa por tabla. Lista vacía = verificación correcta.
 */
fun comparar(local: Preparacion, servidor: Map<TablaHabitos, List<JsonObject>>): List<String> {
    val diferencias = mutableListOf<String>()
    TablaHabitos.entries.forEach { tabla ->
        val aqui = local.de(tabla).filas.size
        val alli = servidor[tabla].orEmpty().size
        if (aqui != alli) diferencias.add("${tabla.etiqueta}: $aqui en el móvil y $alli en la nube")
    }

    val nombres = local.de(TablaHabitos.HABITOS).filas.associate {
        it.primitivo("id")?.longOrNull to it.primitivo("nombre")?.content
    }
    fun porHabito(filas: List<JsonObject>) = filas.groupBy { it.primitivo("habito_id")?.longOrNull }
    val aqui = porHabito(local.de(TablaHabitos.REGISTROS).filas)
    val alli = porHabito(servidor[TablaHabitos.REGISTROS].orEmpty())

    (aqui.keys + alli.keys).sortedBy { it ?: -1 }.forEach { id ->
        val l = resumen(aqui[id].orEmpty())
        val s = resumen(alli[id].orEmpty())
        val habito = nombres[id] ?: "Hábito $id"
        fun difiere(que: String, a: Any?, b: Any?) {
            if (a != b) diferencias.add("$habito: $que $a en el móvil y $b en la nube")
        }
        difiere("días registrados", l.dias, s.dias)
        difiere("días completados", l.completados, s.completados)
        difiere("suma de valores", l.suma, s.suma)
        if (abs(l.sumaDecimal - s.sumaDecimal) > 1e-6) difiere("suma decimal", l.sumaDecimal, s.sumaDecimal)
        difiere("primera fecha", l.primera, s.primera)
        difiere("última fecha", l.ultima, s.ultima)
    }
    return diferencias
}

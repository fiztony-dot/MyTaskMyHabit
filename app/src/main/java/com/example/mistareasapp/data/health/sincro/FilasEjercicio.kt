package com.example.mistareasapp.data.health.sincro

import androidx.room.withTransaction
import com.example.mistareasapp.data.health.PasosDiaEntidad
import com.example.mistareasapp.data.health.ReposoEntidad
import com.example.mistareasapp.data.health.SaludDatabase
import com.example.mistareasapp.data.health.SegmentoEntidad
import com.example.mistareasapp.data.health.SesionEntidad
import java.time.Instant
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

const val SESION = "sesion"
const val PASOS = "pasos"
const val REPOSO = "fcReposo"

private const val MAX_TITULO = 500

/** Una fila tal como la pide el contrato (sección 13 de `docs/EJERCICIO_HEALTH_CONNECT.md`). */
data class Fila(val tipo: String, val datos: JsonObject)

private fun texto(v: String?) = v?.let(::JsonPrimitive) ?: JsonNull
private fun numero(v: Number?) = v?.let(::JsonPrimitive) ?: JsonNull
private fun instante(ms: Long) = JsonPrimitive(Instant.ofEpochMilli(ms).toString())

/** El Worker cuenta caracteres (puntos de código) y rechaza los títulos más largos. */
private fun recortar(titulo: String): String {
    val limpio = titulo.replace("\u0000", "")
    return if (limpio.codePointCount(0, limpio.length) <= MAX_TITULO) limpio
    else limpio.substring(0, limpio.offsetByCodePoints(0, MAX_TITULO))
}

fun filaSesion(s: SesionEntidad, segmentos: List<SegmentoEntidad>, etiqueta: String?) = Fila(SESION, buildJsonObject {
    put("origen", JsonPrimitive(s.origen))
    put("inicio", instante(s.inicioMs))
    put("fin", instante(s.finMs))
    put("desfaseSeg", JsonPrimitive(s.desfaseSeg))
    put("fecha", JsonPrimitive(s.fecha))
    put("tipo", JsonPrimitive(s.tipo))
    put("titulo", texto(s.titulo?.takeIf { it.isNotBlank() }?.let(::recortar)))
    put("etiqueta", texto(etiqueta?.takeIf { it.isNotBlank() }))
    put("duracionSeg", JsonPrimitive(s.duracionSeg))
    put("activoSeg", JsonPrimitive(s.activoSeg))
    put("distanciaM", numero(s.distanciaM))
    put("kcalActivas", numero(s.kcalActivas))
    put("kcalTotales", numero(s.kcalTotales))
    put("fcMedia", numero(s.fcMedia))
    put("fcMaxima", numero(s.fcMaxima))
    put("segmentos", JsonArray(segmentos.sortedBy { it.indice }.map { t ->
        buildJsonObject {
            put("inicio", instante(t.inicioMs))
            put("fin", instante(t.finMs))
            put("tipo", JsonPrimitive(t.tipo))
            // Health Connect usa 0 para «sin repeticiones»
            put("repeticiones", numero(t.repeticiones.takeIf { it > 0 }))
        }
    }))
})

fun filaPasos(d: PasosDiaEntidad) = Fila(PASOS, buildJsonObject {
    put("fecha", JsonPrimitive(d.fecha))
    put("pasos", numero(d.pasos))
    put("distanciaM", numero(d.distanciaM))
    put("objetivo", JsonPrimitive(d.objetivo))
})

fun filaReposo(r: ReposoEntidad) = Fila(REPOSO, buildJsonObject {
    put("fecha", JsonPrimitive(r.fecha))
    put("bpm", JsonPrimitive(r.bpm))
})

/** Todo lo enviable, por clave. Las sesiones eliminadas no salen. */
suspend fun leerFilas(db: SaludDatabase): Map<String, Fila> = db.withTransaction {
    val dao = db.dao()
    val etiquetas = dao.todasLasEtiquetas().associate { (it.origen to it.inicioMs) to it.etiqueta }
    val segmentos = dao.todosLosSegmentos().groupBy { it.origen to it.inicioSesionMs }
    val filas = LinkedHashMap<String, Fila>()
    dao.todasLasSesionesVivas().forEach {
        val id = it.origen to it.inicioMs
        filas["$SESION|${it.origen}|${it.inicioMs}"] = filaSesion(it, segmentos[id].orEmpty(), etiquetas[id])
    }
    dao.todosLosPasos().forEach { filas["$PASOS|${it.fecha}"] = filaPasos(it) }
    dao.todoElReposo().forEach { filas["$REPOSO|${it.fecha}"] = filaReposo(it) }
    filas
}

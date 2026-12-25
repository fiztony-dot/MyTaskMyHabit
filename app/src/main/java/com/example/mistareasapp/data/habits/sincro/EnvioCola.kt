package com.example.mistareasapp.data.habits.sincro

import com.example.mistareasapp.data.habits.migracion.ErrorNube
import com.example.mistareasapp.data.habits.migracion.RespuestaLote
import com.example.mistareasapp.data.habits.migracion.subir
import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Envía la cola con la fila tal como está ahora en Room ([actual]), en los lotes de H3a.
 * Cada lote confirmado sale de la cola en el momento: un fallo posterior no lo repite.
 */
suspend fun enviarCola(
    almacen: AlmacenSincro,
    actual: Map<String, JsonObject>,
    enviar: suspend (List<JsonObject>) -> RespuestaLote,
    esperar: suspend (Long) -> Unit = { delay(it) }
) {
    val foto = almacen.leer().pendientes
    val clavePorOp = LinkedHashMap<JsonObject, String>()
    foto.entries.sortedBy { tablaDe(it.key).ordinal }.forEach { (clave, pendiente) ->
        val datos = actual[clave]
        // Guardado de una fila que ya no está: lo resuelve detectar (borrado o retención)
        if (datos == null && !pendiente.borrar) return@forEach
        val op = JsonObject(
            mapOf(
                "tabla" to JsonPrimitive(tablaDe(clave).remota),
                "accion" to JsonPrimitive(if (datos == null) "delete" else "upsert"),
                "cliente_en" to JsonPrimitive(pendiente.clienteEn),
                "datos" to (datos ?: pendiente.clave)
            )
        )
        clavePorOp[op] = clave
    }
    if (clavePorOp.isEmpty()) return

    subir(clavePorOp.keys.toList(), esperar = esperar, enviar = { lote ->
        val respuesta = enviar(lote)
        val motivos = respuesta.rechazadas.associate { it.indice to it.motivo }
        almacen.actualizar { estado ->
            val pendientes = LinkedHashMap(estado.pendientes)
            val rechazadas = LinkedHashMap(estado.rechazadas)
            lote.forEachIndexed { i, op ->
                val clave = clavePorOp.getValue(op)
                // Si la fila ha vuelto a cambiar durante el envío, sigue pendiente
                if (pendientes[clave] != foto[clave]) return@forEachIndexed
                val enviada = pendientes.remove(clave) ?: return@forEachIndexed
                motivos[i]?.let { rechazadas[clave] = Rechazada(enviada, it, actual[clave]?.let(::huella)) }
            }
            estado.copy(pendientes = pendientes, rechazadas = rechazadas)
        }
        respuesta
    })
}

/** Estado tras un fallo y si merece la pena reintentar. La cola se conserva siempre. */
fun trasError(estado: EstadoSincro, error: ErrorNube): Pair<EstadoSincro, Boolean> =
    if (error is ErrorNube.SesionCaducada) estado.copy(sesionCaducada = true, ultimoError = null) to false
    else estado.copy(ultimoError = error.message) to true

package com.example.mistareasapp.data.habits.migracion

import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

const val MAX_OPERACIONES = 500
/** El Worker admite 512 KB; se deja margen. */
const val MAX_BYTES_LOTE = 500 * 1024

fun operaciones(preparacion: Preparacion, clienteEn: String): List<JsonObject> =
    preparacion.tablas.flatMap { tabla ->
        tabla.filas.map { datos ->
            JsonObject(
                mapOf(
                    "tabla" to JsonPrimitive(tabla.tabla.remota),
                    "accion" to JsonPrimitive("upsert"),
                    "cliente_en" to JsonPrimitive(clienteEn),
                    "datos" to datos
                )
            )
        }
    }

fun cuerpoLote(ops: List<JsonObject>): String = ops.joinToString(",", "{\"ops\":[", "]}")

/** Parte las operaciones en lotes sin alterar el orden. */
fun lotes(
    ops: List<JsonObject>,
    maxOps: Int = MAX_OPERACIONES,
    maxBytes: Int = MAX_BYTES_LOTE
): List<List<JsonObject>> {
    val resultado = mutableListOf<List<JsonObject>>()
    var actual = mutableListOf<JsonObject>()
    var bytes = cuerpoLote(emptyList()).length
    for (op in ops) {
        val tamano = op.toString().toByteArray(Charsets.UTF_8).size + 1
        if (actual.isNotEmpty() && (actual.size >= maxOps || bytes + tamano > maxBytes)) {
            resultado.add(actual)
            actual = mutableListOf()
            bytes = cuerpoLote(emptyList()).length
        }
        actual.add(op)
        bytes += tamano
    }
    if (actual.isNotEmpty()) resultado.add(actual)
    return resultado
}

/** Errores de red o del servidor, con el mensaje que ve el usuario. */
sealed class ErrorNube(mensaje: String) : Exception(mensaje) {
    class SinRed : ErrorNube("Sin conexión. Comprueba la red y vuelve a intentarlo: no se duplicará nada.")
    class SesionCaducada : ErrorNube("La sesión ha caducado. Cierra sesión, vuelve a entrar y repite la operación.")
    class Limite : ErrorNube("Demasiadas peticiones seguidas. Espera unos minutos y vuelve a intentarlo.")
    class Servidor(val codigo: Int) : ErrorNube("El servidor ha fallado (código $codigo). Vuelve a intentarlo más tarde.")
}

class Rechazo(val indice: Int, val motivo: String)
class RespuestaLote(val aplicadas: Int, val rechazadas: List<Rechazo>)

class ResultadoSubida(
    val enviadas: Int,
    val aplicadas: Int,
    /** Motivos de las filas rechazadas, con la tabla a la que pertenecen. */
    val rechazadas: List<String>
)

/**
 * Envía los lotes en orden. Reintenta ante límite de peticiones o fallo del servidor
 * y, si un lote grande sigue fallando, lo parte en dos.
 */
suspend fun subir(
    ops: List<JsonObject>,
    enviar: suspend (List<JsonObject>) -> RespuestaLote,
    alAvanzar: (enviadas: Int, total: Int) -> Unit = { _, _ -> },
    esperar: suspend (Long) -> Unit = { delay(it) }
): ResultadoSubida {
    var enviadas = 0
    var aplicadas = 0
    val rechazadas = mutableListOf<String>()

    suspend fun enviarLote(lote: List<JsonObject>) {
        var intento = 1
        while (true) {
            try {
                val respuesta = enviar(lote)
                enviadas += lote.size
                aplicadas += respuesta.aplicadas
                respuesta.rechazadas.forEach {
                    val tabla = (lote.getOrNull(it.indice)?.get("tabla") as? JsonPrimitive)?.content ?: "?"
                    rechazadas.add("$tabla: ${it.motivo}")
                }
                alAvanzar(enviadas, ops.size)
                return
            } catch (e: ErrorNube) {
                val reintentable = e is ErrorNube.Limite || (e is ErrorNube.Servidor && e.codigo >= 500)
                if (!reintentable) throw e
                if (intento < 3) {
                    esperar(2_000L * intento * intento)
                    intento++
                } else if (e is ErrorNube.Servidor && lote.size > 50) {
                    enviarLote(lote.subList(0, lote.size / 2))
                    enviarLote(lote.subList(lote.size / 2, lote.size))
                    return
                } else throw e
            }
        }
    }

    lotes(ops).forEach { enviarLote(it) }
    return ResultadoSubida(enviadas, aplicadas, rechazadas)
}

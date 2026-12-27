package com.example.mistareasapp.data.health.sincro

import android.util.Log
import com.example.mistareasapp.core.health.ImportadorEjercicio
import com.example.mistareasapp.data.habits.migracion.ErrorNube
import com.example.mistareasapp.data.habits.migracion.subir
import com.example.mistareasapp.data.health.SaludDatabase
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

private const val TAG = "EJERCICIO_NUBE"

/** El interruptor se apagó a mitad de un envío. */
private class Apagado : Exception()

fun codigoDe(e: Throwable): String = when (e) {
    is ErrorNube.SinRed -> "sin_red"
    is ErrorNube.SesionCaducada -> "sesion_caducada"
    is ErrorNube.Limite -> "limite"
    is ErrorNube.Servidor -> "http_${e.codigo}"
    else -> e.javaClass.simpleName
}

/**
 * Lleva `salud_db` a la nube. Solo lee de Room. Con el interruptor apagado no hace nada, y en los
 * logs solo van recuentos y códigos.
 */
class EnviadorEjercicio(
    private val base: () -> SaludDatabase,
    private val almacen: AlmacenEnvio,
    /** null: en este equipo no hay a dónde enviar (emulador sin servidor falso). */
    private val api: ApiEjercicio?,
    private val ahora: () -> Instant = Instant::now,
    private val esperar: suspend (Long) -> Unit = { delay(it) }
) {
    /** Lee Room y anota lo pendiente. No usa la red. */
    suspend fun anotar(): Map<String, Fila> =
        // El mismo cerrojo que la importación y las copias: la base no cambia ni se cierra a medias
        ImportadorEjercicio.cerrojo.withLock {
            val filas = leerFilas(base())
            almacen.actualizar { detectar(it, filas, ahora()) }
            filas
        }

    /** «Enviar ahora»: lo marcado con error vuelve a tener sus intentos. */
    fun reintentarErrores() = almacen.actualizar { estado ->
        estado.copy(pendientes = estado.pendientes.mapValues {
            if (it.value.conError) it.value.copy(intentos = 0) else it.value
        })
    }

    /** true si no hay que reintentar. Lo no entregado sigue pendiente. */
    suspend fun enviar(): Boolean = envio.withLock {
        val inicial = almacen.leer()
        if (!inicial.activo || inicial.sesionCaducada) return true
        if (api == null) {
            almacen.actualizar { it.copy(ultimoError = "sin_servidor") }
            return true
        }
        try {
            val filas = anotar()
            val foto = almacen.leer().pendientes
            val claves = LinkedHashMap<JsonObject, String>()
            foto.forEach { (clave, pendiente) ->
                val fila = filas[clave] ?: return@forEach
                if (pendiente.conError) return@forEach
                val op = JsonObject(
                    mapOf(
                        "tipo" to JsonPrimitive(fila.tipo),
                        "clienteEn" to JsonPrimitive(pendiente.clienteEn),
                        "datos" to fila.datos
                    )
                )
                claves[op] = clave
            }
            subir(claves.keys.toList(), esperar = esperar, enviar = { lote ->
                if (!almacen.leer().activo) throw Apagado()
                val respuesta = api.enviar(lote)
                val rechazos = respuesta.rechazadas.associate { it.indice to it.motivo }
                anotarEntrega(lote.map { claves.getValue(it) }, foto, rechazos)
                respuesta
            })
            val estado = almacen.actualizar { if (it.porEnviar == 0) it.copy(ultimoError = null) else it }
            Log.i(TAG, "Envío: operaciones=${claves.size} pendientes=${estado.porEnviar} conError=${estado.conError}")
            true
        } catch (e: CancellationException) {
            throw e
        } catch (e: Apagado) {
            true
        } catch (e: Exception) {
            val codigo = codigoDe(e)
            Log.w(TAG, "Fallo: $codigo")
            val caducada = e is ErrorNube.SesionCaducada
            almacen.actualizar { it.copy(ultimoError = codigo, sesionCaducada = caducada || it.sesionCaducada) }
            // Un 4xx no se arregla insistiendo: queda para la reconciliación diaria
            caducada || (e is ErrorNube.Servidor && e.codigo in 400..499)
        }
    }

    private fun anotarEntrega(lote: List<String>, foto: Map<String, Pendiente>, rechazos: Map<Int, String>) {
        val momento = ahora().toEpochMilli()
        almacen.actualizar { estado ->
            val pendientes = LinkedHashMap(estado.pendientes)
            val enviadas = LinkedHashMap(estado.enviadas)
            lote.forEachIndexed { i, clave ->
                // Si cambió o se invalidó durante el envío, se queda como está
                val enviada = pendientes[clave]?.takeIf { it == foto[clave] } ?: return@forEachIndexed
                val codigo = rechazos[i]
                if (codigo == null) {
                    enviadas[clave] = Enviada(enviada.huella, momento)
                    pendientes.remove(clave)
                } else {
                    pendientes[clave] = enviada.copy(intentos = enviada.intentos + 1, codigo = codigo)
                }
            }
            estado.copy(pendientes = pendientes, enviadas = enviadas, ultimaCorrectaMs = momento, ultimoError = null)
        }
    }

    /** «Verificar sin subir»: compara recuentos. Ni escribe en la nube ni cambia el estado. */
    suspend fun verificar(): String {
        if (!almacen.leer().activo) return "El envío está apagado."
        val destino = api ?: return "No hay servidor al que preguntar (sin_servidor)."
        return try {
            val filas = ImportadorEjercicio.cerrojo.withLock { leerFilas(base()) }
            val aqui = Recuentos(
                filas.values.count { it.tipo == SESION },
                filas.values.count { it.tipo == PASOS },
                filas.values.count { it.tipo == REPOSO }
            )
            val fechas = filas.values.map { LocalDate.parse((it.datos.getValue("fecha") as JsonPrimitive).content) }
            val hoy = ahora().atZone(ZoneId.systemDefault()).toLocalDate()
            val desde = minOf(PRIMERA_FECHA, fechas.minOrNull() ?: PRIMERA_FECHA)
            val alli = destino.contar(desde, maxOf(hoy, fechas.maxOrNull() ?: hoy))
            informe(aqui, alli)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            "No se ha podido verificar (${codigoDe(e)})."
        }
    }

    companion object {
        /** Un solo envío a la vez. */
        private val envio = Mutex()
        private val PRIMERA_FECHA: LocalDate = LocalDate.of(2015, 1, 1)
    }
}

fun informe(aqui: Recuentos, alli: Recuentos): String {
    val lineas = listOf(
        Triple("Entrenamientos", aqui.sesiones, alli.sesiones),
        Triple("Días con pasos", aqui.pasos, alli.pasos),
        Triple("Días con pulso en reposo", aqui.reposo, alli.reposo)
    ).joinToString("\n") { (nombre, local, nube) -> "$nombre: $local en el móvil y $nube en la nube" }
    return when {
        aqui == alli -> "Verificación correcta.\n$lineas"
        alli.sesiones >= aqui.sesiones && alli.pasos >= aqui.pasos && alli.reposo >= aqui.reposo ->
            "La nube tiene más filas que este móvil. Es normal si aquí se han dejado de tener: " +
                "de la nube no se borra nada.\n$lineas"
        else -> "Faltan filas en la nube.\n$lineas"
    }
}

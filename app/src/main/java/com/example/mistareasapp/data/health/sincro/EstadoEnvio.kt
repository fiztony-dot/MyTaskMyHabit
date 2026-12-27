package com.example.mistareasapp.data.health.sincro

import java.security.MessageDigest
import java.time.Instant
import java.time.temporal.ChronoUnit
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

/** Veces que se envía una fila rechazada antes de dejarla «con error». */
const val MAX_INTENTOS = 3

/** Lo último que la nube aceptó de una fila. */
@Serializable
data class Enviada(val huella: String, val enviadoMs: Long)

/** Fila por enviar. [clienteEn] es cuándo se detectó ese contenido y no cambia al reenviarlo. */
@Serializable
data class Pendiente(
    val huella: String,
    val clienteEn: String,
    val intentos: Int = 0,
    /** Código del último rechazo del servidor. */
    val codigo: String? = null
) {
    val conError get() = intentos >= MAX_INTENTOS
}

@Serializable
data class EstadoEnvio(
    /** El interruptor. Apagado no se hace ninguna petición. */
    val activo: Boolean = false,
    val enviadas: Map<String, Enviada> = emptyMap(),
    val pendientes: Map<String, Pendiente> = emptyMap(),
    val ultimaCorrectaMs: Long? = null,
    /** Solo un código. */
    val ultimoError: String? = null,
    val sesionCaducada: Boolean = false
) {
    val porEnviar get() = pendientes.values.count { !it.conError }
    val conError get() = pendientes.values.count { it.conError }
}

fun huella(datos: JsonObject): String =
    MessageDigest.getInstance("SHA-256").digest(datos.toString().toByteArray())
        .take(12).joinToString("") { "%02x".format(it) }

/**
 * Anota como pendiente lo que difiera de lo enviado. Lo que ya no está en el móvil deja de estar
 * pendiente y no se toca en la nube: aquí no existen los borrados.
 */
fun detectar(estado: EstadoEnvio, filas: Map<String, Fila>, ahora: Instant): EstadoEnvio {
    val momento = ahora.truncatedTo(ChronoUnit.MILLIS)
    val pendientes = LinkedHashMap<String, Pendiente>()
    filas.forEach { (clave, fila) ->
        val nueva = huella(fila.datos)
        val anterior = estado.pendientes[clave]
        if (anterior != null && anterior.huella == nueva) {
            // Si el reloj iba adelantado y se corrigió, el servidor rechazaría la hora antigua
            pendientes[clave] =
                if (Instant.parse(anterior.clienteEn) > momento) anterior.copy(clienteEn = momento.toString())
                else anterior
        } else if (anterior != null || estado.enviadas[clave]?.huella != nueva) {
            // Con algo pendiente, el envío pudo llegar sin respuesta: se manda aunque vuelva atrás
            pendientes[clave] = Pendiente(nueva, momento.toString())
        }
    }
    return estado.copy(pendientes = pendientes)
}

package com.example.mistareasapp.data.health.sincro

import java.io.File
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/** Excluido de la copia automática de Android y del traspaso entre móviles: ver `res/xml`. */
const val FICHERO_ENVIO_EJERCICIO = "ejercicio_sincro.json"

/** El estado de envío, fuera de Room. Se escribe en un temporal y se renombra. */
class AlmacenEnvio(private val fichero: File) {
    private val json = Json { ignoreUnknownKeys = true }
    private val _estado = MutableStateFlow(cargar())
    val estado = _estado.asStateFlow()

    // Un fichero ilegible equivale a apagado y sin nada enviado: ni una petición
    private fun cargar(): EstadoEnvio =
        runCatching { json.decodeFromString<EstadoEnvio>(fichero.readText()) }.getOrDefault(EstadoEnvio())

    fun leer(): EstadoEnvio = _estado.value

    @Synchronized
    fun actualizar(cambio: (EstadoEnvio) -> EstadoEnvio): EstadoEnvio {
        val nuevo = cambio(_estado.value)
        if (nuevo != _estado.value) {
            val temporal = File(fichero.path + ".tmp")
            temporal.writeText(json.encodeToString(nuevo))
            if (!temporal.renameTo(fichero)) {
                fichero.delete()
                check(temporal.renameTo(fichero)) { "No se pudo guardar el estado de envío" }
            }
            _estado.value = nuevo
        }
        return nuevo
    }

    /** Tras restaurar `salud_db`: se olvida todo lo enviado; el interruptor se queda como estaba. */
    fun invalidar() = actualizar { EstadoEnvio(activo = it.activo) }
}

package com.example.mistareasapp.data.habits.sincro

import java.io.File
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/** La cola en un fichero propio, fuera de Room. Se escribe en un temporal y se renombra. */
class AlmacenSincro(private val fichero: File) {
    private val cerrojo = Mutex()
    private val json = Json { ignoreUnknownKeys = true }
    private val _estado = MutableStateFlow(cargar())
    val estado = _estado.asStateFlow()

    // Un fichero ilegible equivale a empezar de cero: la reconciliación rehace la cola
    private fun cargar(): EstadoSincro =
        runCatching { json.decodeFromString<EstadoSincro>(fichero.readText()) }.getOrDefault(EstadoSincro())

    fun leer(): EstadoSincro = _estado.value

    suspend fun actualizar(cambio: suspend (EstadoSincro) -> EstadoSincro): EstadoSincro = cerrojo.withLock {
        val nuevo = cambio(_estado.value)
        if (nuevo != _estado.value) {
            val temporal = File(fichero.path + ".tmp")
            temporal.writeText(json.encodeToString(nuevo))
            if (!temporal.renameTo(fichero)) {
                fichero.delete()
                check(temporal.renameTo(fichero)) { "No se pudo guardar la cola" }
            }
            _estado.value = nuevo
        }
        nuevo
    }
}

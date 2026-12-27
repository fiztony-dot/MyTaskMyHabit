package com.example.mistareasapp.core.health

import android.content.Context
import java.io.File
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/** Excluido de la copia automática de Android: ver `res/xml`. */
const val FICHERO_ESTADO_EJERCICIO = "ejercicio_estado.json"

const val OBJETIVO_PASOS = 7000

/** Importación a medias: se lee hacia atrás desde [hastaMs] hasta [limiteMs]. */
@Serializable
data class Avance(
    val inicioMs: Long,
    val hastaMs: Long,
    val limiteMs: Long,
    val datos: Set<Dato>,
    val conHistorial: Boolean
)

@Serializable
data class EstadoEjercicio(
    val objetivo: Int = OBJETIVO_PASOS,
    /** Token de cambios de las sesiones. Solo avanza tras confirmar la transacción. */
    val token: String? = null,
    val ultimaLecturaMs: Long? = null,
    /** Lo que ya tiene hecha la primera importación. */
    val importados: Set<Dato> = emptySet(),
    val conHistorial: Boolean = false,
    val avance: Avance? = null,
    /** Sin datos personales: solo el tipo de error. */
    val error: String? = null,
    val aviso: String? = null
)

/** El estado de lectura, en un fichero propio fuera de Room. Se escribe aparte y se renombra. */
class AlmacenEjercicio(private val fichero: File) {
    private val json = Json { ignoreUnknownKeys = true }
    private val _estado = MutableStateFlow(cargar())
    val estado = _estado.asStateFlow()

    // Un fichero ilegible equivale a empezar de cero: importar otra vez no duplica
    private fun cargar(): EstadoEjercicio =
        runCatching { json.decodeFromString<EstadoEjercicio>(fichero.readText()) }.getOrDefault(EstadoEjercicio())

    fun leer(): EstadoEjercicio = _estado.value

    @Synchronized
    fun actualizar(cambio: (EstadoEjercicio) -> EstadoEjercicio): EstadoEjercicio {
        val nuevo = cambio(_estado.value)
        if (nuevo != _estado.value) {
            val temporal = File(fichero.path + ".tmp")
            temporal.writeText(json.encodeToString(nuevo))
            if (!temporal.renameTo(fichero)) {
                fichero.delete()
                check(temporal.renameTo(fichero)) { "No se pudo guardar el estado" }
            }
            _estado.value = nuevo
        }
        return nuevo
    }

    /** Tras restaurar `salud_db`: se olvida hasta dónde se había leído; el objetivo se queda. */
    fun releerTodo() = actualizar { EstadoEjercicio(objetivo = it.objetivo) }

    companion object {
        @Volatile
        private var instancia: AlmacenEjercicio? = null

        fun de(context: Context): AlmacenEjercicio = instancia ?: synchronized(this) {
            instancia ?: AlmacenEjercicio(File(context.applicationContext.filesDir, FICHERO_ESTADO_EJERCICIO))
                .also { instancia = it }
        }
    }
}

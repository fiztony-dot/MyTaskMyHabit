package com.example.mistareasapp.core.health

import java.time.Instant
import java.time.LocalDate

/** Las sesiones solo se importan de Zepp. */
const val ORIGEN_ZEPP = "com.huami.watch.hmwatchmanager"

/** Cada tipo de dato se lee solo si tiene su permiso. */
enum class Dato { SESIONES, PASOS, DISTANCIA, KCAL_ACTIVAS, KCAL_TOTALES, PULSO, REPOSO }

data class Permisos(val datos: Set<Dato>, val historial: Boolean, val segundoPlano: Boolean)

data class TramoHc(val inicio: Instant, val fin: Instant, val tipo: Int, val repeticiones: Int)

data class SesionHc(
    val id: String,
    val origen: String,
    val inicio: Instant,
    val fin: Instant,
    val desfaseSeg: Int?,
    val tipo: Int,
    val titulo: String?,
    val tramos: List<TramoHc>,
    val modificado: Instant
)

/** null: sin permiso o sin dato. Nunca 0 por falta de dato. */
data class MetricasSesion(
    val distanciaM: Double? = null,
    val kcalActivas: Double? = null,
    val kcalTotales: Double? = null,
    val fcMedia: Long? = null,
    val fcMaxima: Long? = null
)

data class PaginaSesiones(val sesiones: List<SesionHc>, val siguiente: String?)

data class PaginaCambios(
    val altas: List<SesionHc>,
    val borrados: List<String>,
    val siguiente: String,
    val hayMas: Boolean,
    val caducado: Boolean = false
)

/** Lo que el importador necesita de Health Connect. Solo lectura. */
interface FuenteSalud {
    suspend fun permisos(): Permisos

    /** El registro más antiguo que se deja leer de los [datos], o null si no hay ninguno. */
    suspend fun masAntiguo(datos: Set<Dato>): Instant?

    suspend fun sesiones(desde: Instant, hasta: Instant, pagina: String?): PaginaSesiones

    /** Agregados sobre el intervalo, solo del [origen] de la sesión y de los [datos] con permiso. */
    suspend fun metricas(origen: String, inicio: Instant, fin: Instant, datos: Set<Dato>): MetricasSesion

    // Agregados por día natural, los dos extremos incluidos. Un día sin datos no aparece
    suspend fun pasosPorDia(desde: LocalDate, hasta: LocalDate): Map<LocalDate, Long>
    suspend fun distanciaPorDia(desde: LocalDate, hasta: LocalDate): Map<LocalDate, Double>
    suspend fun reposoPorDia(desde: LocalDate, hasta: LocalDate): Map<LocalDate, Long>

    suspend fun nuevoToken(): String
    suspend fun cambios(token: String): PaginaCambios
}

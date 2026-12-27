package com.example.mistareasapp.core.health

import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit

/** Health Connect de mentira, para pruebas. Todo lo que contiene es inventado. */
class FuenteSaludFalsa(private val zona: ZoneId = ZoneId.systemDefault()) : FuenteSalud {
    var concedidos = Permisos(Dato.values().toSet(), historial = true, segundoPlano = false)
    val lista = mutableListOf<SesionHc>()
    val metricasPorInicio = mutableMapOf<Instant, MetricasSesion>()
    /** origen → pasos de cada día. El agregado toma Zepp si tiene el día, como su prioridad. */
    val pasos = mutableMapOf<String, MutableMap<LocalDate, Long>>()
    val distancia = mutableMapOf<LocalDate, Double>()
    val reposo = mutableMapOf<LocalDate, Long>()
    val paginasDeCambios = mutableListOf<PaginaCambios>()
    var tokenCaducado = false
    var porPagina = 100
    var fallarEnSesiones: (Instant) -> Boolean = { false }
    var fallarEnMetricas = false
    var tokens = 0
    val rangosPedidos = mutableListOf<Pair<Instant, Instant>>()

    override suspend fun permisos() = concedidos

    override suspend fun masAntiguo(datos: Set<Dato>): Instant? = (
        lista.map { it.inicio } +
            (pasos.values.flatMap { it.keys } + reposo.keys).map { it.atStartOfDay(zona).toInstant() }
        ).minOrNull()

    override suspend fun sesiones(desde: Instant, hasta: Instant, pagina: String?): PaginaSesiones {
        check(!fallarEnSesiones(desde)) { "fallo simulado" }
        rangosPedidos += desde to hasta
        val todas = lista.filter { it.inicio >= desde && it.inicio <= hasta }.sortedBy { it.inicio }
        val primera = pagina?.toInt() ?: 0
        val siguiente = (primera + porPagina).takeIf { it < todas.size }
        return PaginaSesiones(todas.drop(primera).take(porPagina), siguiente?.toString())
    }

    override suspend fun metricas(origen: String, inicio: Instant, fin: Instant, datos: Set<Dato>): MetricasSesion {
        check(!fallarEnMetricas) { "fallo simulado" }
        val m = metricasPorInicio[inicio] ?: MetricasSesion()
        return MetricasSesion(
            m.distanciaM.takeIf { Dato.DISTANCIA in datos },
            m.kcalActivas.takeIf { Dato.KCAL_ACTIVAS in datos },
            m.kcalTotales.takeIf { Dato.KCAL_TOTALES in datos },
            m.fcMedia.takeIf { Dato.PULSO in datos },
            m.fcMaxima.takeIf { Dato.PULSO in datos }
        )
    }

    private fun <T> Map<LocalDate, T>.entre(desde: LocalDate, hasta: LocalDate) =
        filterKeys { it in desde..hasta }

    override suspend fun pasosPorDia(desde: LocalDate, hasta: LocalDate): Map<LocalDate, Long> {
        val otros = pasos.filterKeys { it != ORIGEN_ZEPP }.values.fold(emptyMap<LocalDate, Long>()) { a, b -> a + b }
        return (otros + pasos[ORIGEN_ZEPP].orEmpty()).entre(desde, hasta)
    }

    override suspend fun distanciaPorDia(desde: LocalDate, hasta: LocalDate) = distancia.entre(desde, hasta)
    override suspend fun reposoPorDia(desde: LocalDate, hasta: LocalDate) = reposo.entre(desde, hasta)

    override suspend fun nuevoToken() = "token-${++tokens}"

    override suspend fun cambios(token: String): PaginaCambios {
        if (tokenCaducado) {
            tokenCaducado = false
            return PaginaCambios(emptyList(), emptyList(), token, hayMas = false, caducado = true)
        }
        return paginasDeCambios.removeFirstOrNull()
            ?: PaginaCambios(emptyList(), emptyList(), token, hayMas = false)
    }

    companion object {
        /** 9 sesiones en el último mes, 7 días de pasos y de reposo. */
        fun deMuestra(ahora: Instant = Instant.now()): FuenteSaludFalsa {
            val fuente = FuenteSaludFalsa()
            val base = ahora.truncatedTo(ChronoUnit.DAYS)
            val tipos = listOf(74, 74, 0, 74, 37, 74, 0, 74, 0)
            tipos.forEachIndexed { i, tipo ->
                val inicio = base.minus(Duration.ofDays(3L * i + 1)).plus(Duration.ofHours(10))
                val fin = inicio.plus(Duration.ofMinutes(30L + i))
                val tramos = if (tipo != 74) listOf(TramoHc(inicio, fin, 0, 0)) else listOf(
                    TramoHc(inicio, inicio.plusSeconds(600), 62, 0),
                    TramoHc(inicio.plusSeconds(600), inicio.plusSeconds(690), 39, 0),
                    TramoHc(inicio.plusSeconds(690), fin, 62, 0)
                )
                fuente.lista += SesionHc(
                    "muestra-$i", ORIGEN_ZEPP, inicio, fin, 3600, tipo, null, tramos, fin
                )
                fuente.metricasPorInicio[inicio] = MetricasSesion(
                    distanciaM = if (tipo == 0) null else 900.0 + 10 * i,
                    kcalActivas = 200.0 + i,
                    kcalTotales = 260.0 + i,
                    fcMedia = 120L + i,
                    fcMaxima = 150L + i
                )
            }
            val hoy = LocalDate.now()
            fuente.pasos[ORIGEN_ZEPP] = (0L..6L).associate { hoy.minusDays(it) to 5000 + 500 * it }.toMutableMap()
            (0L..6L).forEach {
                fuente.distancia[hoy.minusDays(it)] = 3500.0 + 100 * it
                fuente.reposo[hoy.minusDays(it)] = 55 + it
            }
            return fuente
        }
    }
}

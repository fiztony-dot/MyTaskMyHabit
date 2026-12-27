package com.example.mistareasapp.core.notifications.tasks

import com.example.mistareasapp.data.tasks.Prioridad
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

enum class FaseAviso { INICIAL, CORTA, LARGA, VENCIDA }

data class PasoAviso(
    val indice: Int,
    val triggerMs: Long,
    val fase: FaseAviso,
    val kEnFase: Int,  // 0 for initial, 1..N for others
    val nEnFase: Int   // 0 for initial/vencida, N for corta/larga
)

object SecuenciaAvisos {

    val HORA_INICIO_SILENCIO: LocalTime = LocalTime.of(22, 0)
    val HORA_FIN_SILENCIO: LocalTime = LocalTime.of(8, 0)
    val HORA_PRIMER_CICLO: LocalTime = LocalTime.of(7, 45)

    fun estaEnVentana(ms: Long, zona: ZoneId = ZoneId.systemDefault()): Boolean {
        val hora = Instant.ofEpochMilli(ms).atZone(zona).toLocalTime()
        return hora >= HORA_INICIO_SILENCIO || hora < HORA_FIN_SILENCIO
    }

    // Next 08:00 for a time that is in the silent window (22:00–08:00)
    fun proximoInicio(ms: Long, zona: ZoneId = ZoneId.systemDefault()): Long {
        val zdt = Instant.ofEpochMilli(ms).atZone(zona)
        val hora = zdt.toLocalTime()
        val fecha = if (hora < HORA_FIN_SILENCIO) zdt.toLocalDate() else zdt.toLocalDate().plusDays(1)
        return fecha.atTime(HORA_FIN_SILENCIO).atZone(zona).toInstant().toEpochMilli()
    }

    fun calcular(prioridad: Prioridad, baseMs: Long): List<PasoAviso> {
        val zona = ZoneId.systemDefault()

        // If base falls in silent window, shift to next 08:00
        val baseEfectiva = if (estaEnVentana(baseMs, zona)) proximoInicio(baseMs, zona) else baseMs

        val baseDate: LocalDate = Instant.ofEpochMilli(baseEfectiva).atZone(zona).toLocalDate()
        val result = mutableListOf<PasoAviso>()
        var idx = 0

        // Paso 0: initial (shifted to 08:00 if in window; not filtered since shift guarantees it's outside)
        result.add(PasoAviso(idx++, baseEfectiva, FaseAviso.INICIAL, 0, 0))

        when (prioridad) {
            Prioridad.ALTA -> {
                // Fase corta: +10min, +20min, +30min — filter steps that fall in window
                val cortaSteps = listOf(10L, 20L, 30L)
                    .map { m -> baseEfectiva + m * 60_000L }
                    .filterNot { estaEnVentana(it, zona) }
                cortaSteps.forEachIndexed { i, t ->
                    result.add(PasoAviso(idx++, t, FaseAviso.CORTA, i + 1, cortaSteps.size))
                }

                // Fase larga: +2h, +4h, +6h — filter steps in window (replaces tope22 rule)
                val largaSteps = listOf(2L, 4L, 6L)
                    .map { h -> baseEfectiva + h * 3_600_000L }
                    .filterNot { estaEnVentana(it, zona) }
                largaSteps.forEachIndexed { i, t ->
                    result.add(PasoAviso(idx++, t, FaseAviso.LARGA, i + 1, largaSteps.size))
                }

                // Fase vencida: día+1 a día+14 a las 09:00 (09:00 never in window)
                for (d in 1..14) {
                    val t = baseDate.plusDays(d.toLong()).atTime(9, 0).atZone(zona).toInstant().toEpochMilli()
                    result.add(PasoAviso(idx++, t, FaseAviso.VENCIDA, d, 14))
                }
            }

            Prioridad.MEDIA -> {
                // Fase corta: +10min, +20min, +30min — filter steps in window
                val cortaSteps = listOf(10L, 20L, 30L)
                    .map { m -> baseEfectiva + m * 60_000L }
                    .filterNot { estaEnVentana(it, zona) }
                cortaSteps.forEachIndexed { i, t ->
                    result.add(PasoAviso(idx++, t, FaseAviso.CORTA, i + 1, cortaSteps.size))
                }

                // Fase larga: día+1 09:00, día+2 09:00 (09:00 never in window)
                val dias = listOf(1L, 2L)
                dias.forEachIndexed { i, d ->
                    val t = baseDate.plusDays(d).atTime(9, 0).atZone(zona).toInstant().toEpochMilli()
                    result.add(PasoAviso(idx++, t, FaseAviso.LARGA, i + 1, dias.size))
                }

                // Fase vencida: día+3 a día+14 a las 09:00
                for (d in 3..14) {
                    val t = baseDate.plusDays(d.toLong()).atTime(9, 0).atZone(zona).toInstant().toEpochMilli()
                    result.add(PasoAviso(idx++, t, FaseAviso.VENCIDA, d, 14))
                }
            }

            Prioridad.BAJA -> {
                // Fase larga: +7d, +14d, +21d, +28d a las 09:00 (09:00 never in window)
                val semanas = listOf(7L, 14L, 21L, 28L)
                semanas.forEachIndexed { i, days ->
                    val t = baseDate.plusDays(days).atTime(9, 0).atZone(zona).toInstant().toEpochMilli()
                    result.add(PasoAviso(idx++, t, FaseAviso.LARGA, i + 1, semanas.size))
                }
            }
        }

        return result
    }

    // Siguiente paso futuro: inicial con tolerancia 60 min, el resto estrictamente futuro
    fun siguientePasoFuturo(secuencia: List<PasoAviso>, ahoraMs: Long): PasoAviso? =
        secuencia.firstOrNull { paso ->
            if (paso.fase == FaseAviso.INICIAL) paso.triggerMs > ahoraMs - 60 * 60_000L
            else paso.triggerMs > ahoraMs
        }

    // Primer paso de fase LARGA futuro (para saltar a fase larga al abrir el aviso)
    fun primerPasoLarga(secuencia: List<PasoAviso>, ahoraMs: Long): PasoAviso? =
        secuencia.firstOrNull { it.triggerMs > ahoraMs && it.fase == FaseAviso.LARGA }
            ?: secuencia.firstOrNull { it.triggerMs > ahoraMs && it.fase == FaseAviso.VENCIDA }
}

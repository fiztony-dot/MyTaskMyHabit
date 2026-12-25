package com.example.mistareasapp.core.notifications.habits

import com.example.mistareasapp.data.habits.FrecuenciaHabito
import com.example.mistareasapp.data.habits.Habito
import com.example.mistareasapp.data.habits.HabitoHistorial
import com.example.mistareasapp.data.habits.TipoObjetivoHabito
import com.example.mistareasapp.data.habits.diasSemanaSet
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.temporal.ChronoUnit
import kotlin.math.ceil

data class HabitoAlertaResultado(
    val tipo: TipoAlertaHabito,
    val cumplidos: Int = 0,
    val objetivo: Int = 0,
    val diasRestantes: Int = 0
)

enum class TipoAlertaHabito { DIARIA, SEMANAL, MENSUAL }

object HabitoAlertaEvaluador {
    fun evaluar(
        habito: Habito,
        ahora: LocalDateTime,
        progresoHoy: HabitoHistorial?,
        historial: List<HabitoHistorial>
    ): HabitoAlertaResultado? {
        if (!habito.alertaActivada || habito.horaAlerta == null ||
            ahora.toLocalTime().isBefore(habito.horaAlerta) ||
            habito.tipoObjetivo.name == "LIMITE_MAXIMO" ||
            habito.pausado ||
            !habito.aplicaEn(ahora.toLocalDate())
        ) return null

        return when (habito.frecuencia) {
            FrecuenciaHabito.DIARIA -> if (progresoHoy?.completado != true) {
                HabitoAlertaResultado(TipoAlertaHabito.DIARIA)
            } else null
            FrecuenciaHabito.SEMANAL -> evaluarPeriodo(
                habito, ahora.toLocalDate(), historial,
                ahora.toLocalDate().with(java.time.DayOfWeek.MONDAY),
                ahora.toLocalDate().with(java.time.DayOfWeek.SUNDAY),
                TipoAlertaHabito.SEMANAL
            )
            FrecuenciaHabito.MENSUAL -> evaluarPeriodo(
                habito, ahora.toLocalDate(), historial,
                ahora.toLocalDate().withDayOfMonth(1),
                ahora.toLocalDate().withDayOfMonth(ahora.toLocalDate().lengthOfMonth()),
                TipoAlertaHabito.MENSUAL
            )
        }
    }

    private fun evaluarPeriodo(
        habito: Habito,
        hoy: LocalDate,
        historial: List<HabitoHistorial>,
        inicio: LocalDate,
        fin: LocalDate,
        tipo: TipoAlertaHabito
    ): HabitoAlertaResultado? {
        // Días que quedan para registrar, hoy incluido, sin contar los no aplicables
        val diasRestantes = generateSequence(hoy) { it.plusDays(1) }
            .takeWhile { !it.isAfter(fin) }
            .count { habito.aplicaEn(it) }
        if (habito.tipoObjetivo == TipoObjetivoHabito.CUANTITATIVO) {
            return evaluarCantidad(habito, hoy, historial, inicio, tipo, diasRestantes)
        }
        val cumplidos = historial.asSequence()
            .filter { it.completado && it.fecha in inicio..hoy }
            .map { it.fecha }
            .distinct()
            .count()
        val objetivo = habito.objetivoPorcentajeDias?.let { ceil((fin.toEpochDay() - inicio.toEpochDay() + 1) * it / 100.0).toInt() }
            ?: (habito.objetivoValor ?: habito.vecesPorDia).coerceAtLeast(1)
        return if (cumplidos + diasRestantes <= objetivo) {
            HabitoAlertaResultado(tipo, cumplidos, objetivo, diasRestantes)
        } else null
    }

    // El objetivo es una cantidad acumulada en el periodo y no hay máximo por día,
    // así que el último día posible es el último día aplicable del periodo.
    private fun evaluarCantidad(
        habito: Habito,
        hoy: LocalDate,
        historial: List<HabitoHistorial>,
        inicio: LocalDate,
        tipo: TipoAlertaHabito,
        diasRestantes: Int
    ): HabitoAlertaResultado? {
        val objetivo = (habito.objetivoValor ?: habito.vecesPorDia).coerceAtLeast(1)
        // Igual que en los cálculos de la app: por día manda el registro de id más alto
        val acumulado = historial
            .filter { it.fecha in inicio..hoy }
            .groupBy { it.fecha }
            .values.sumOf { delDia -> delDia.maxBy { it.id }.valorProgreso }
        return if (acumulado < objetivo && diasRestantes <= 1) {
            HabitoAlertaResultado(tipo, acumulado, objetivo, diasRestantes)
        } else null
    }

    private fun Habito.aplicaEn(fecha: LocalDate): Boolean =
        diasSemanaSet()?.contains(fecha.dayOfWeek) ?: true

    fun estaEnVentanaDeQuinceMinutos(horaAlerta: LocalTime, ahora: LocalDateTime): Boolean {
        val inicio = ahora.minusMinutes(15)
        val hoy = ahora.toLocalDate()
        return sequenceOf(hoy, hoy.minusDays(1))
            .map { LocalDateTime.of(it, horaAlerta) }
            .any { !it.isBefore(inicio) && !it.isAfter(ahora) }
    }
}
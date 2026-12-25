package com.example.mistareasapp.core.notifications.habits

import com.example.mistareasapp.data.habits.FrecuenciaHabito
import com.example.mistareasapp.data.habits.Habito
import com.example.mistareasapp.data.habits.HabitoHistorial
import com.example.mistareasapp.data.habits.TipoObjetivoHabito
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertNotNull
import org.junit.Test

class HabitoAlertaEvaluadorTest {
    private val ahora = LocalDateTime.of(2026, 9, 12, 18, 15)

    @Test
    fun diarioSinRegistroNotificaYConRegistroNo() {
        val habito = habito(FrecuenciaHabito.DIARIA)
        assertEquals(TipoAlertaHabito.DIARIA, HabitoAlertaEvaluador.evaluar(habito, ahora, null, emptyList())?.tipo)
        assertNull(HabitoAlertaEvaluador.evaluar(habito, ahora, historial(ahora.toLocalDate()), emptyList()))
    }

    @Test
    fun semanalEnRiesgoCuandoNoQuedanDiasSuficientes() {
        val habito = habito(FrecuenciaHabito.SEMANAL).copy(vecesPorDia = 5)
        val historial = listOf(
            historial(LocalDate.of(2026, 9, 8)),
            historial(LocalDate.of(2026, 9, 9)),
            historial(LocalDate.of(2026, 9, 10))
        )
        val resultado = HabitoAlertaEvaluador.evaluar(habito, ahora, null, historial)
        assertNotNull(resultado)
        assertEquals(3, resultado?.cumplidos)
        assertEquals(2, resultado?.diasRestantes)
    }

    @Test
    fun mensualEnRiesgoYLimiteMaximoNoAplica() {
        val mensual = habito(FrecuenciaHabito.MENSUAL).copy(vecesPorDia = 5)
        val historial = listOf(
            historial(LocalDate.of(2026, 9, 1)),
            historial(LocalDate.of(2026, 9, 2)),
            historial(LocalDate.of(2026, 9, 3))
        )
        assertNotNull(HabitoAlertaEvaluador.evaluar(mensual, LocalDateTime.of(2026, 9, 29, 18, 0), null, historial))
        assertNull(HabitoAlertaEvaluador.evaluar(mensual.copy(tipoObjetivo = TipoObjetivoHabito.LIMITE_MAXIMO), ahora, null, historial))
    }

    // ── A1: hábitos pausados ────────────────────────────────────────────────

    @Test
    fun pausadoNoNotificaEnNingunaFrecuencia() {
        val domingo = LocalDateTime.of(2026, 9, 13, 18, 15)
        FrecuenciaHabito.values().forEach { frecuencia ->
            val habito = habito(frecuencia).copy(vecesPorDia = 3)
            assertNull(evaluar(habito.copy(pausado = true), LocalDateTime.of(2026, 9, 30, 18, 15)))
            assertNull(evaluar(habito.copy(pausado = true), domingo))
        }
        assertNotNull(evaluar(habito(FrecuenciaHabito.DIARIA), domingo))
    }

    // ── A1: días no aplicables ──────────────────────────────────────────────

    @Test
    fun diarioSoloNotificaEnSusDias() {
        val lunesMiercolesViernes = habito(FrecuenciaHabito.DIARIA).copy(diasSemana = "1,3,5")
        assertNull(evaluar(lunesMiercolesViernes, ahora)) // sábado
        assertNotNull(evaluar(lunesMiercolesViernes, LocalDateTime.of(2026, 9, 11, 18, 15))) // viernes
    }

    @Test
    fun diasNoAplicablesNoCuentanComoRestantes() {
        // Objetivo 3 de lunes a viernes, 2 hechos: el viernes es el último día posible.
        val habito = habito(FrecuenciaHabito.SEMANAL).copy(vecesPorDia = 3, diasSemana = "1,2,3,4,5")
        val historial = listOf(historial(LocalDate.of(2026, 9, 7)), historial(LocalDate.of(2026, 9, 8)))
        val viernes = LocalDateTime.of(2026, 9, 11, 18, 15)
        val resultado = evaluar(habito, viernes, historial)
        assertEquals(1, resultado?.diasRestantes)
        assertNull(evaluar(habito, ahora, historial)) // sábado: no aplica
    }

    // ── A1: cuantitativos con objetivo semanal o mensual ────────────────────

    @Test
    fun cuantitativoSemanalSumaCantidadesYSoloAvisaElUltimoDia() {
        val habito = cuantitativo(FrecuenciaHabito.SEMANAL, objetivo = 20)
        val historial = listOf(
            cantidad(LocalDate.of(2026, 9, 8), 5),
            cantidad(LocalDate.of(2026, 9, 9), 5),
            cantidad(LocalDate.of(2026, 9, 6), 50) // domingo de la semana anterior
        )
        assertNull(evaluar(habito, ahora, historial)) // sábado: el domingo aún se puede llegar
        val domingo = LocalDateTime.of(2026, 9, 13, 18, 15)
        val resultado = evaluar(habito, domingo, historial)
        assertEquals(10, resultado?.cumplidos)
        assertEquals(20, resultado?.objetivo)
        assertEquals(1, resultado?.diasRestantes)
        assertNull(evaluar(habito, domingo, historial + cantidad(LocalDate.of(2026, 9, 13), 10)))
    }

    @Test
    fun cuantitativoMensualSumaElMesYSoloAvisaElUltimoDia() {
        val habito = cuantitativo(FrecuenciaHabito.MENSUAL, objetivo = 100)
        val historial = listOf(
            cantidad(LocalDate.of(2026, 9, 1), 60),
            cantidad(LocalDate.of(2026, 8, 31), 90) // mes anterior
        )
        assertNull(evaluar(habito, LocalDateTime.of(2026, 9, 29, 18, 0), historial))
        assertEquals(60, evaluar(habito, LocalDateTime.of(2026, 9, 30, 18, 0), historial)?.cumplidos)
        assertNull(evaluar(habito, LocalDateTime.of(2026, 9, 30, 18, 0), historial + cantidad(LocalDate.of(2026, 9, 2), 40)))
    }

    @Test
    fun cuantitativoUsaElUltimoRegistroDeCadaDia() {
        val habito = cuantitativo(FrecuenciaHabito.SEMANAL, objetivo = 20)
        val dia = LocalDate.of(2026, 9, 8)
        val historial = listOf(cantidad(dia, 15).copy(id = 1), cantidad(dia, 8).copy(id = 2))
        assertEquals(8, evaluar(habito, LocalDateTime.of(2026, 9, 13, 18, 15), historial)?.cumplidos)
    }

    // ── Casos normales ──────────────────────────────────────────────────────

    @Test
    fun antesDeLaHoraOConAlertaDesactivadaNoNotifica() {
        val habito = habito(FrecuenciaHabito.DIARIA)
        assertNull(evaluar(habito, LocalDateTime.of(2026, 9, 12, 17, 59)))
        assertNull(evaluar(habito.copy(alertaActivada = false), ahora))
    }

    @Test
    fun semanalConMargenNoNotifica() {
        val habito = habito(FrecuenciaHabito.SEMANAL).copy(vecesPorDia = 3)
        assertNull(evaluar(habito, LocalDateTime.of(2026, 9, 8, 18, 15)))
    }

    private fun evaluar(habito: Habito, momento: LocalDateTime, historial: List<HabitoHistorial> = emptyList()) =
        HabitoAlertaEvaluador.evaluar(
            habito, momento, historial.lastOrNull { it.fecha == momento.toLocalDate() }, historial
        )

    private fun cuantitativo(frecuencia: FrecuenciaHabito, objetivo: Int) = habito(frecuencia).copy(
        tipoObjetivo = TipoObjetivoHabito.CUANTITATIVO, objetivoValor = objetivo
    )

    private fun cantidad(fecha: LocalDate, valor: Int) =
        HabitoHistorial(habitoId = 1, fecha = fecha, valorProgreso = valor, completado = false)

    private fun habito(frecuencia: FrecuenciaHabito) = Habito(
        nombre = "Lectura",
        frecuencia = frecuencia,
        alertaActivada = true,
        horaAlerta = LocalTime.of(18, 0)
    )

    private fun historial(fecha: LocalDate) = HabitoHistorial(habitoId = 1, fecha = fecha, completado = true)
}
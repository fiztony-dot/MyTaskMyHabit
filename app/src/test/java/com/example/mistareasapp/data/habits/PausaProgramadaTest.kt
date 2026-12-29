package com.example.mistareasapp.data.habits

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/** Pausa con fecha futura (A-H2). Datos inventados. */
class PausaProgramadaTest {
    private val hoy = LocalDate.of(2026, 12, 10)
    private fun dia(d: Int) = LocalDate.of(2026, 12, d)
    private val activo = Habito(id = 3, nombre = "Ejemplo", fechaInicio = dia(1))
    private fun pausa(inicio: LocalDate, fin: LocalDate? = null) = HabitoPausa(id = 1, habitoId = 3, fechaInicio = inicio, fechaFin = fin)
    private fun enPausaDesde(inicio: LocalDate) = activo.copy(pausado = true, fechaInicioPausa = inicio)

    @Test fun `pausa futura - activo hoy y en pausa el dia de inicio`() {
        val pausas = listOf(pausa(dia(20)))

        assertSame(activo, conEstadoDePausa(activo, pausas, hoy))
        assertEquals(dia(20), pausas.pausaProgramada(hoy)?.fechaInicio)
        assertFalse(conEstadoDePausa(activo, pausas, dia(19)).pausado)

        val llegado = conEstadoDePausa(activo, pausas, dia(20))
        assertTrue(llegado.pausado)
        assertEquals(dia(20), llegado.fechaInicioPausa)
        assertNull(pausas.pausaProgramada(dia(20)))
    }

    @Test fun `un habito marcado en pausa antes de tiempo vuelve a figurar activo`() {
        val alDia = conEstadoDePausa(enPausaDesde(dia(20)), listOf(pausa(dia(20))), hoy)

        assertFalse(alDia.pausado)
        assertNull(alDia.fechaInicioPausa)
    }

    @Test fun `pausa en curso, abierta o que empieza hoy no cambia nada`() {
        for (inicio in listOf(dia(2), hoy)) {
            val habito = enPausaDesde(inicio)
            assertSame(habito, conEstadoDePausa(habito, listOf(pausa(inicio)), hoy))
        }
        // Sin periodos (datos antiguos) manda lo guardado
        val antiguo = enPausaDesde(dia(2))
        assertSame(antiguo, conEstadoDePausa(antiguo, emptyList(), hoy))
    }

    @Test fun `pausa pasada deja el habito activo`() {
        assertSame(activo, conEstadoDePausa(activo, listOf(pausa(dia(2), dia(5))), hoy))
    }

    @Test fun `con reanudacion programada sigue en pausa hasta ese dia`() {
        val habito = enPausaDesde(dia(2))
        val pausas = listOf(pausa(dia(2), dia(15)))

        assertSame(habito, conEstadoDePausa(habito, pausas, dia(14)))
        val terminado = conEstadoDePausa(habito, pausas, dia(15))
        assertFalse(terminado.pausado)
        assertEquals(dia(15), terminado.fechaFinPausa)
    }

    @Test fun `cambiar la fecha de inicio cambia el dia en que entra en pausa`() {
        val adelantada = listOf(pausa(dia(20)).copy(fechaInicio = dia(9)))
        assertTrue(conEstadoDePausa(activo, adelantada, hoy).pausado)

        val retrasada = listOf(pausa(dia(20)).copy(fechaInicio = dia(28)))
        assertFalse(conEstadoDePausa(activo, retrasada, dia(20)).pausado)
    }

    @Test fun `el peso baja desde el inicio de la pausa, no desde que se programo`() {
        val pausas = listOf(pausa(dia(20)))

        assertEquals(360L, pesoConPausa(360L, conEstadoDePausa(activo, pausas, hoy), hoy))
        assertEquals(360L, pesoConPausa(360L, conEstadoDePausa(activo, pausas, dia(20)), dia(20)))
        val dia90 = dia(20).plusDays(90)
        assertEquals(180L, pesoConPausa(360L, conEstadoDePausa(activo, pausas, dia90), dia90))
        val dia180 = dia(20).plusDays(180)
        assertEquals(0L, pesoConPausa(360L, conEstadoDePausa(activo, pausas, dia180), dia180))
    }

    @Test fun `sin pausa futura el peso es el de antes`() {
        // La cuenta que hacía el ViewModel antes de A-H2
        fun antes(base: Long, h: Habito, fecha: LocalDate): Long {
            val inicio = h.fechaInicioPausa
            if (!h.pausado || inicio == null) return base
            val dias = java.time.temporal.ChronoUnit.DAYS.between(inicio, fecha).toInt().coerceAtLeast(0)
            return (base * maxOf(0.0, (180 - dias) / 180.0)).toLong()
        }
        for (h in listOf(activo, enPausaDesde(dia(1)), enPausaDesde(hoy), enPausaDesde(hoy.minusDays(200)))) {
            for (base in listOf(1L, 77L, 900L)) assertEquals(antes(base, h, hoy), pesoConPausa(base, h, hoy))
        }
    }

    @Test fun `la pausa programada se puede quitar y la que esta en curso no`() {
        assertTrue(puedeBorrarPausa(activo, pausa(dia(20)), hoy))
        assertFalse(puedeBorrarPausa(enPausaDesde(dia(2)), pausa(dia(2)), hoy))
        assertFalse(puedeBorrarPausa(enPausaDesde(dia(2)), pausa(dia(2), dia(15)), hoy))
        assertEquals("Pausa programada desde el 20 dic 2026", textoPausaProgramada(pausa(dia(20))).replace(".", ""))
    }
}

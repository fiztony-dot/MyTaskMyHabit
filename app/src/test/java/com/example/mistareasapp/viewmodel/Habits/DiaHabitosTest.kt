package com.example.mistareasapp.viewmodel.Habits

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test

class DiaHabitosTest {
    private val viernes = LocalDate.of(2026, 9, 11)
    private var reloj = viernes
    private val dia = DiaHabitos { reloj }

    @Test
    fun marcarTrasCambiarDeDiaUsaLaFechaDeLaAccion() {
        reloj = viernes.plusDays(1) // la app sigue abierta, sin refrescar
        assertEquals(viernes.plusDays(1), dia.paraMarcar())
        assertEquals(viernes.plusDays(1), dia.seleccionada.value)
        assertEquals(viernes.plusDays(1), dia.hoy.value)
    }

    @Test
    fun unaFechaPasadaElegidaSeRespetaAlCambiarDeDia() {
        dia.cambiar(viernes.minusDays(3))
        reloj = viernes.plusDays(1)
        assertEquals(viernes.minusDays(3), dia.paraMarcar())
        assertEquals(viernes.plusDays(1), dia.hoy.value)
    }

    @Test
    fun volverAHoyVuelveASeguirElCalendario() {
        dia.cambiar(viernes.minusDays(1))
        dia.cambiar(viernes)
        reloj = viernes.plusDays(2)
        dia.refrescar()
        assertEquals(viernes.plusDays(2), dia.seleccionada.value)
    }
}

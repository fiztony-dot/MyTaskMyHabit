package com.example.mistareasapp.viewmodel.Habits

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.time.LocalDate

/**
 * Día seleccionado en las pantallas de hábitos. Mientras el usuario no elija otra fecha,
 * sigue a «hoy», que se vuelve a leer del reloj en cada acción y no al abrir la pantalla.
 */
class DiaHabitos(private val reloj: () -> LocalDate = LocalDate::now) {
    private val _hoy = MutableStateFlow(reloj())
    private val _seleccionada = MutableStateFlow(_hoy.value)
    private var sigueHoy = true

    val hoy = _hoy.asStateFlow()
    val seleccionada = _seleccionada.asStateFlow()

    fun cambiar(fecha: LocalDate) {
        refrescar()
        sigueHoy = fecha == _hoy.value
        _seleccionada.value = fecha
    }

    fun refrescar() {
        val actual = reloj()
        _hoy.value = actual
        if (sigueHoy) _seleccionada.value = actual
    }

    /** Fecha en la que hay que guardar una marca hecha ahora mismo. */
    fun paraMarcar(): LocalDate {
        refrescar()
        return _seleccionada.value
    }
}

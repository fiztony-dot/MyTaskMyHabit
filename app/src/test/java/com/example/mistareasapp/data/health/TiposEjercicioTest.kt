package com.example.mistareasapp.data.health

import com.example.mistareasapp.core.health.formatoDistancia
import com.example.mistareasapp.core.health.formatoDuracion
import com.example.mistareasapp.core.health.formatoKcal
import com.example.mistareasapp.core.health.formatoNumero
import com.example.mistareasapp.core.health.formatoPulso
import com.example.mistareasapp.core.health.limpiarEtiqueta
import com.example.mistareasapp.core.health.nombreTipoEjercicio
import com.example.mistareasapp.core.health.objetivoValido
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TiposEjercicioTest {
    @Test fun `nombres de los tipos`() {
        assertEquals(
            listOf(
                "Natación en piscina", "Natación en aguas abiertas", "Caminata", "Senderismo", "Carrera", "Fuerza",
                "Halterofilia", "Bicicleta", "Bicicleta estática", "Entrenamiento libre", "Tipo 76"
            ),
            listOf(74, 73, 79, 37, 56, 70, 81, 8, 9, 0, 76).map(::nombreTipoEjercicio)
        )
    }

    @Test fun formatos() {
        assertEquals("45 s", formatoDuracion(45))
        assertEquals("30 min", formatoDuracion(1800))
        assertEquals("1 min 30 s", formatoDuracion(90))
        assertEquals("1 h 05 min", formatoDuracion(3900))
        assertEquals("900 m", formatoDistancia(900.4))
        assertEquals("3,50 km", formatoDistancia(3500.0))
        assertEquals("—", formatoDistancia(null))
        assertEquals("—", formatoKcal(null))
        assertEquals("—", formatoPulso(null))
        assertEquals("12.345", formatoNumero(12345))
    }

    @Test fun objetivo() {
        assertEquals(9000, objetivoValido(" 9000 "))
        listOf("", "0", "99", "100001", "7.000", "abc").forEach { assertNull(objetivoValido(it)) }
    }

    @Test fun etiquetas() {
        assertEquals("Pádel dobles", limpiarEtiqueta("  Pádel   dobles "))
        assertNull(limpiarEtiqueta("   "))
        assertEquals(40, limpiarEtiqueta("x".repeat(60))!!.length)
    }
}

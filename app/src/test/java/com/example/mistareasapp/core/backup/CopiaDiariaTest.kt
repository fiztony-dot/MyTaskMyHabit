package com.example.mistareasapp.core.backup

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class CopiaDiariaTest {
    private val hecho = mutableListOf<String>()

    private fun ejecutar(integra: () -> Boolean) =
        copiaDiaria(integra, { hecho += "dañada" }, { hecho += "copia" })

    @Test fun `con la base buena copia`() {
        ejecutar { true }
        assertEquals(listOf("copia"), hecho)
    }

    @Test fun `con la base dañada no copia ni purga`() {
        ejecutar { false }
        assertEquals(listOf("dañada"), hecho)
    }

    @Test fun `si no se puede comprobar no hace ninguna de las dos`() {
        assertThrows(IllegalStateException::class.java) { ejecutar { error("base ocupada") } }
        assertEquals(emptyList<String>(), hecho)
    }
}

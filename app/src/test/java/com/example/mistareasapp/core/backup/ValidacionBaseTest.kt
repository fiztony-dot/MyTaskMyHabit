package com.example.mistareasapp.core.backup

import java.io.File
import java.io.IOException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

// integrity_check y la lectura real necesitan Android: aquí se comprueba la decisión
class ValidacionBaseTest {
    @get:Rule val carpeta = TemporaryFolder()

    private val buena = DatosBase(true, 33, TABLAS_ESPERADAS + "android_metadata")
    private fun base(): File = carpeta.newFile().apply { writeText("SQLite format 3\u0000resto") }
    private fun motivo(datos: DatosBase) = motivoDeRechazo(base(), 33) { datos }

    @Test fun `un archivo valido pasa, con o sin las tablas antiguas de tareas`() {
        assertNull(motivo(buena))
        assertNull(motivo(buena.copy(tablas = buena.tablas + "tareas_table" + "categorias_table")))
    }

    @Test fun `un archivo que no es SQLite no llega a abrirse`() {
        val texto = carpeta.newFile().apply { writeText("esto no es una base") }
        val vacio = carpeta.newFile()

        listOf(texto, vacio).forEach {
            val resultado = motivoDeRechazo(it, 33) { error("no debe abrirse") }
            assertEquals("El archivo no es una base de datos SQLite válida.", resultado)
        }
    }

    @Test fun `otra version se rechaza diciendo cual trae y cual espera`() {
        listOf(32, 34, 0).forEach {
            assertEquals("El archivo es de la versión $it de la base y la app necesita la 33.", motivo(buena.copy(version = it)))
        }
    }

    @Test fun `si faltan tablas se dicen`() {
        assertEquals(
            "Al archivo le faltan tablas: habitos, lista_items.",
            motivo(buena.copy(tablas = buena.tablas - "lista_items" - "habitos"))
        )
    }

    @Test fun `una base danada o ilegible se rechaza`() {
        assertEquals("El archivo está dañado: no pasa la comprobación de integridad.", motivo(buena.copy(integra = false)))
        assertEquals(
            "El archivo está dañado y no se puede leer.",
            motivoDeRechazo(base(), 33) { throw IOException("malformed") }
        )
    }

    @Test fun `un archivo rechazado no genera copia ni sustituye nada`() {
        val pasos = mutableListOf<String>()

        val resultado = importarConCopia(
            validar = { "no vale" },
            copiaPrevia = { pasos += "copia"; null },
            sustituir = { pasos += "sustituir" }
        )

        assertEquals(ResultadoImportacion.RECHAZADA, resultado)
        assertEquals(emptyList<String>(), pasos)
    }
}

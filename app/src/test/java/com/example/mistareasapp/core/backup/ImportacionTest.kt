package com.example.mistareasapp.core.backup

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.time.LocalDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class ImportacionTest {
    @get:Rule val carpeta = TemporaryFolder()

    private val momento = LocalDateTime.of(2026, 12, 27, 10, 0, 0)
    private fun base(contenido: String) = "SQLite format 3\u0000$contenido".toByteArray()

    @Test fun `sin copia previa no se sustituye nada`() {
        var sustituida = false

        val resultado = importarConCopia({ null }, { null }) { sustituida = true }

        assertEquals(ResultadoImportacion.SIN_COPIA, resultado)
        assertFalse(sustituida)
    }

    @Test fun `con la carpeta de copias inservible la base queda intacta`() {
        val actual = carpeta.newFile("tareas_db").apply { writeBytes(base("actual")) }
        val noEsCarpeta = carpeta.newFile("ocupado")

        val resultado = importarConCopia(
            validar = { null },
            copiaPrevia = { runCatching { copiarBaseSinSobrescribir(actual, noEsCarpeta, momento) }.getOrNull() },
            sustituir = { sustituirBase(actual) { base("nueva").inputStream() } }
        )

        assertEquals(ResultadoImportacion.SIN_COPIA, resultado)
        assertTrue(actual.readBytes().contentEquals(base("actual")))
    }

    @Test fun `la copia previa guarda lo que habia antes de sustituir`() {
        val actual = carpeta.newFile("tareas_db").apply { writeBytes(base("actual")) }
        val diario = File(actual.path + "-journal").apply { writeText("x") }
        val dir = carpeta.newFolder()

        val resultado = importarConCopia(
            validar = { null },
            copiaPrevia = { copiarBaseSinSobrescribir(actual, dir, momento, ETIQUETA_IMPORTAR) },
            sustituir = { sustituirBase(actual) { base("nueva").inputStream() } }
        )

        assertEquals(ResultadoImportacion.IMPORTADA, resultado)
        assertTrue(actual.readBytes().contentEquals(base("nueva")))
        assertTrue(copiasAntesDeImportar(dir).single().fichero.readBytes().contentEquals(base("actual")))
        assertFalse(diario.exists())
    }

    @Test fun `un origen que no se abre, se corta o no es una base deja la actual como estaba`() {
        val actual = carpeta.newFile("tareas_db").apply { writeBytes(base("actual")) }
        val cortado = object : InputStream() {
            override fun read(): Int = throw IOException("corte")
        }

        listOf<() -> InputStream?>({ null }, { cortado }, { "esto no es una base".toByteArray().inputStream() })
            .forEach { origen ->
                assertThrows(Exception::class.java) { sustituirBase(actual, origen) }
                assertTrue(actual.readBytes().contentEquals(base("actual")))
                assertFalse(File(actual.path + ".importando").exists())
            }
        assertEquals(
            ResultadoImportacion.ERROR,
            importarConCopia({ null }, { actual }) { sustituirBase(actual) { null } }
        )
    }

    @Test fun `dos importaciones en el mismo segundo conservan las dos copias, la ultima primero`() {
        val origen = carpeta.newFile("tareas_db")
        val dir = carpeta.newFolder()
        listOf("uno", "dos").forEach {
            origen.writeText(it)
            copiarBaseSinSobrescribir(origen, dir, momento, ETIQUETA_IMPORTAR)
        }
        copiarBaseSinSobrescribir(origen, dir, momento)

        assertEquals(listOf("dos", "uno"), copiasAntesDeImportar(dir).map { it.fichero.readText() })
        assertEquals("backup_2026-12-27_10-00-00_antes-de-importar.db", copiasAntesDeImportar(dir).last().fichero.name)
    }

    @Test fun `las copias diarias no se llevan las hechas antes de importar`() {
        val origen = carpeta.newFile("tareas_db").apply { writeText("x") }
        val dir = carpeta.newFolder()
        val previa = copiarBaseSinSobrescribir(origen, dir, momento, ETIQUETA_IMPORTAR)
        previa.setLastModified(1_000)
        val diarias = (1..9).map { dia ->
            copiarBaseSinSobrescribir(origen, dir, momento.plusDays(dia.toLong())).apply { setLastModified(dia * 100_000L) }
        }

        assertEquals(diarias.take(2).toSet(), copiasSobrantes(dir).toSet())

        val importaciones = (1..10).map { copiarBaseSinSobrescribir(origen, dir, momento.plusDays(it.toLong()), ETIQUETA_IMPORTAR) }
        assertEquals(diarias.take(2).toSet() + previa, copiasSobrantes(dir).toSet())
        assertEquals(10, importaciones.size)
    }
}

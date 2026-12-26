package com.example.mistareasapp.core.backup

import com.example.mistareasapp.data.habits.MotivoCopia
import com.example.mistareasapp.data.habits.guardarCopia
import com.example.mistareasapp.data.habits.listarCopias
import java.time.LocalDateTime
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class NombresCopiaTest {
    @get:Rule val carpeta = TemporaryFolder()

    private val momento = LocalDateTime.of(2026, 12, 26, 21, 50, 7)

    @Test fun `dos copias en el mismo segundo no se sobrescriben`() {
        val dir = carpeta.newFolder()
        val origen = carpeta.newFile("tareas_db")

        val copias = listOf("uno", "dos", "tres").map { contenido ->
            origen.writeText(contenido)
            copiarBaseSinSobrescribir(origen, dir, momento)
        }

        assertEquals(
            listOf("backup_2026-12-26_21-50-07.db", "backup_2026-12-26_21-50-07_2.db", "backup_2026-12-26_21-50-07_3.db"),
            copias.map { it.name }
        )
        assertEquals(listOf("uno", "dos", "tres"), copias.map { it.readText() })
    }

    @Test fun `restaurar recien creada la copia - la previa va a otro fichero`() {
        val dir = carpeta.newFolder()
        val origen = carpeta.newFile("tareas_db")
        origen.writeText("A")
        val elegida = copiarBaseSinSobrescribir(origen, dir, momento)

        origen.writeText("B")
        copiarBaseSinSobrescribir(origen, dir, momento)

        assertEquals("A", elegida.readText())
    }

    @Test fun `una copia antigua sin segundos tampoco se toca`() {
        val dir = carpeta.newFolder()
        val antigua = dir.resolve("backup_2026-12-26_21-50.db").apply { writeText("vieja") }
        val origen = carpeta.newFile("tareas_db").apply { writeText("nueva") }

        copiarBaseSinSobrescribir(origen, dir, momento)

        assertEquals("vieja", antigua.readText())
    }

    @Test fun `las copias de habitos del mismo instante se conservan y se listan`() {
        val dir = carpeta.newFolder()
        guardarCopia(dir, "primera", momento, MotivoCopia.EDITAR)
        guardarCopia(dir, "segunda", momento, MotivoCopia.EDITAR)

        assertEquals(listOf("segunda", "primera"), listarCopias(dir).map { it.fichero.readText() })
        assertEquals(listOf(MotivoCopia.EDITAR, MotivoCopia.EDITAR), listarCopias(dir).map { it.motivo })
    }
}

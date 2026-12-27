package com.example.mistareasapp.core.backup

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.time.LocalDateTime

class BaseDanadaTest {
    @get:Rule val carpeta = TemporaryFolder()

    private val momento = LocalDateTime.of(2026, 12, 27, 10, 45, 0)
    private fun base(nombre: String = "tareas_db") = carpeta.newFile(nombre).apply { writeText("rota") }
    private val estado get() = File(carpeta.root, "estado")
    private val copias get() = File(carpeta.root, "copias")

    @Test fun `copia sin tocar el original y deja la marca`() {
        val base = base()
        assertNull(baseDanada(estado, base.name))
        conservarDanada(base, estado, copias, momento)
        assertEquals("rota", base.readText())
        assertEquals("rota", baseDanada(estado, base.name)!!.copia!!.readText())
    }

    @Test fun `mientras esta pendiente no copia otra vez`() {
        val base = base()
        conservarDanada(base, estado, copias, momento)
        conservarDanada(base, estado, copias, momento.plusMinutes(1))
        assertEquals(1, copias.listFiles()!!.size)
    }

    @Test fun `un daño posterior no sobrescribe la copia anterior`() {
        val base = base()
        conservarDanada(base, estado, copias, momento)
        val primera = baseDanada(estado, base.name)!!.copia!!
        olvidarDanada(estado, base.name)
        assertNull(baseDanada(estado, base.name))
        base.writeText("rota de nuevo")
        conservarDanada(base, estado, copias, momento)
        assertNotEquals(primera, baseDanada(estado, base.name)!!.copia)
        assertEquals("rota", primera.readText())
    }

    @Test fun `si no se puede copiar avisa igual`() {
        val base = base()
        conservarDanada(base, estado, carpeta.newFile("no_es_carpeta"), momento)
        assertNull(baseDanada(estado, base.name)!!.copia)
        assertEquals("rota", base.readText())
    }

    @Test fun `cada base lleva su marca`() {
        conservarDanada(base("salud_db"), estado, copias, momento)
        assertNull(baseDanada(estado, "tareas_db"))
    }
}

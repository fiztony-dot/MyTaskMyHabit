package com.example.mistareasapp.data.health

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.test.core.app.ApplicationProvider
import com.example.mistareasapp.core.backup.CopiasSalud
import com.example.mistareasapp.core.health.AlmacenEjercicio
import com.example.mistareasapp.core.health.Dato
import com.example.mistareasapp.data.baseDanadaPendiente
import com.example.mistareasapp.data.carpetaDeDanadas
import com.example.mistareasapp.data.health.sincro.Enviada
import com.example.mistareasapp.data.health.sincro.EstadoEnvio
import com.example.mistareasapp.data.health.sincro.Pendiente
import com.example.mistareasapp.data.health.sincro.SincroEjercicio
import com.example.mistareasapp.data.registrarBaseDanada
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** Con datos inventados y en la carpeta temporal de Robolectric. */
@RunWith(RobolectricTestRunner::class)
class EmpezarDeCeroTest {
    @get:Rule val carpeta = TemporaryFolder()
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val base get() = context.getDatabasePath(NOMBRE_BASE_SALUD)
    private val copias get() = carpetaDeDanadas(context, NOMBRE_BASE_SALUD)
    private val lectura get() = AlmacenEjercicio.de(context)
    private val envio get() = SincroEjercicio.almacen(context)

    // Los dos almacenes son únicos por proceso: se dejan como nuevos para las demás pruebas
    @After fun cerrar() {
        SaludDatabase.cerrar()
        runCatching { lectura.actualizar { com.example.mistareasapp.core.health.EstadoEjercicio() } }
        runCatching { envio.actualizar { EstadoEnvio() } }
    }

    private fun apartadas() = copias.listFiles().orEmpty()
        .filter { it.name.startsWith("apartada_") && it.name.endsWith(".db") }

    private fun danar(contenido: String = "esto no es una base inventada") {
        SaludDatabase.cerrar()
        base.parentFile!!.mkdirs()
        base.writeText(contenido)
        registrarBaseDanada(context, NOMBRE_BASE_SALUD)
    }

    private fun conEstado() {
        lectura.actualizar {
            it.copy(objetivo = 9000, token = "token", ultimaLecturaMs = 5, importados = setOf(Dato.SESIONES))
        }
        envio.actualizar {
            EstadoEnvio(
                activo = true, enviadas = mapOf("a" to Enviada("h", 1)),
                pendientes = mapOf("b" to Pendiente("h", "2027-01-01T00:00:00Z")), ultimaCorrectaMs = 2
            )
        }
    }

    private fun empezar(destino: File = copias) = runBlocking { CopiasSalud.empezarDeCero(context, destino) }

    @Test fun `conserva el fichero danado y crea una base vacia en version 1`() {
        danar()
        File(base.path + "-journal").writeText("diario inventado")
        assertNull(empezar())

        val apartada = apartadas().single()
        assertEquals("esto no es una base inventada", apartada.readText())
        assertEquals("diario inventado", File(apartada.path + "-journal").readText())
        assertNull(baseDanadaPendiente(context, NOMBRE_BASE_SALUD))
        assertTrue(saludSana(context))
        SaludDatabase.cerrar()
        SQLiteDatabase.openDatabase(base.path, null, SQLiteDatabase.OPEN_READONLY).use {
            assertEquals(1, it.version)
            TABLAS_SALUD.forEach { tabla ->
                it.rawQuery("SELECT COUNT(*) FROM $tabla", null).use { c -> c.moveToFirst(); assertEquals(0, c.getInt(0)) }
            }
        }
    }

    @Test fun `dos usos seguidos no se sobrescriben`() {
        danar("primera inventada")
        assertNull(empezar())
        danar("segunda inventada")
        assertNull(empezar())
        assertEquals(setOf("primera inventada", "segunda inventada"), apartadas().map { it.readText() }.toSet())
    }

    @Test fun `reinicia la lectura y el envio y deja el interruptor apagado`() {
        danar()
        conEstado()
        assertNull(empezar())
        val estado = lectura.leer()
        assertNull(estado.token)
        assertNull(estado.ultimaLecturaMs)
        assertTrue(estado.importados.isEmpty())
        assertEquals(9000, estado.objetivo)
        assertEquals(EstadoEnvio(), envio.leer())
    }

    @Test fun `tareas_db no cambia`() {
        val tareas = context.getDatabasePath("tareas_db").apply {
            parentFile!!.mkdirs()
            writeText("contenido inventado de tareas")
        }
        val diario = File(tareas.path + "-journal").apply { writeText("diario de tareas") }
        val antes = tareas.lastModified()
        danar()
        assertNull(empezar())
        assertArrayEquals("contenido inventado de tareas".toByteArray(), tareas.readBytes())
        assertEquals("diario de tareas", diario.readText())
        assertEquals(antes, tareas.lastModified())
    }

    @Test fun `si no se puede conservar no crea la nueva ni toca nada`() {
        danar()
        conEstado()
        val antesLectura = lectura.leer()
        val antesEnvio = envio.leer()
        val mensaje = empezar(carpeta.newFile("no_es_carpeta"))
        assertTrue(mensaje!!.startsWith("No se ha podido conservar"))
        assertEquals("esto no es una base inventada", base.readText())
        assertNotNull(baseDanadaPendiente(context, NOMBRE_BASE_SALUD))
        assertEquals(antesLectura, lectura.leer())
        assertEquals(antesEnvio, envio.leer())
    }

    @Test fun `con la base sana no hace nada`() {
        runBlocking { SaludDatabase.obtener(context).dao().etiquetar(EtiquetaEntidad("o", 1, "Inventada")) }
        conEstado()
        val antes = envio.leer()
        assertEquals("La base de ejercicio no está dañada.", empezar())
        assertEquals("Inventada", runBlocking { SaludDatabase.obtener(context).dao().etiqueta("o", 1) }!!.etiqueta)
        assertEquals(antes, envio.leer())
        assertTrue(apartadas().isEmpty())
    }
}

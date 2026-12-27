package com.example.mistareasapp.data.health

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.mistareasapp.data.VERSION_BASE
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class SaludDatabaseTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private lateinit var db: SaludDatabase
    private val dao get() = db.dao()

    @Before fun abrir() { db = SaludDatabase.construir(context) }
    @After fun cerrar() = db.close()

    private fun sesion(inicio: Long = 1_000, hcId: String = "a") = SesionEntidad(
        origen = "origen.inventado", inicioMs = inicio, hcId = hcId, finMs = inicio + 1_800_000, desfaseSeg = 3600,
        fecha = "2027-01-02", tipo = 74, titulo = null, duracionSeg = 1800, activoSeg = 1700, distanciaM = null,
        kcalActivas = null, kcalTotales = null, fcMedia = null, fcMaxima = null, modificadoMs = 1, eliminadoMs = null
    )

    private fun tramo(indice: Int, tipo: Int = 62) =
        SegmentoEntidad("origen.inventado", 1_000, indice, 1_000L + indice, 1_001L + indice, tipo, 0)

    @Test fun `se crea en su propio fichero con sus tablas y no toca tareas_db`() = runBlocking {
        dao.guardarSesion(sesion(), listOf(tramo(0)))
        assertTrue(context.getDatabasePath(NOMBRE_BASE_SALUD).exists())
        assertFalse(context.getDatabasePath("tareas_db").exists())
        assertEquals(1, db.openHelper.readableDatabase.version)
        val tablas = db.openHelper.readableDatabase.query("SELECT name FROM sqlite_master WHERE type='table'").use { c ->
            buildSet { while (c.moveToNext()) add(c.getString(0)) }
        }
        assertTrue(tablas.containsAll(TABLAS_SALUD))
        assertEquals(33, VERSION_BASE)
    }

    @Test fun `los nulos se conservan como nulos`() = runBlocking {
        dao.guardarSesion(sesion(), emptyList())
        val leida = dao.sesion("origen.inventado", 1_000)!!
        assertNull(leida.distanciaM)
        assertNull(leida.fcMedia)
        assertNull(leida.titulo)
        dao.insertar(PasosDiaEntidad("2027-01-02", null, null, 7000, 1))
        assertNull(dao.pasosDe("2027-01-02")!!.pasos)
    }

    @Test fun `actualizar sustituye los segmentos y conserva la etiqueta`() = runBlocking {
        dao.guardarSesion(sesion(), listOf(tramo(0), tramo(1), tramo(2)))
        dao.etiquetar(EtiquetaEntidad("origen.inventado", 1_000, "Pádel"))
        dao.guardarSesion(sesion(hcId = "b"), listOf(tramo(0, tipo = 39)))
        assertEquals(1, dao.contarSesiones())
        assertEquals(listOf(39), dao.segmentos("origen.inventado", 1_000).map { it.tipo })
        assertEquals("b", dao.sesion("origen.inventado", 1_000)!!.hcId)
        assertEquals("Pádel", dao.etiqueta("origen.inventado", 1_000)!!.etiqueta)
    }

    @Test fun `si fallan los segmentos no cambia nada`() = runBlocking {
        dao.guardarSesion(sesion(), listOf(tramo(0)))
        assertThrows(Exception::class.java) {
            runBlocking { dao.guardarSesion(sesion(hcId = "b"), listOf(tramo(1), tramo(1))) }
        }
        assertEquals("a", dao.sesion("origen.inventado", 1_000)!!.hcId)
        assertEquals(listOf(0), dao.segmentos("origen.inventado", 1_000).map { it.indice })
    }

    @Test fun `insertar dos veces la misma clave falla en lugar de sustituir`() {
        runBlocking { dao.insertar(sesion()) }
        assertThrows(Exception::class.java) { runBlocking { dao.insertar(sesion(hcId = "b")) } }
    }

    @Test fun `el borrado logico saca la sesion de la lista sin borrarla`() = runBlocking {
        dao.guardarSesion(sesion(), listOf(tramo(0)))
        dao.marcarEliminada("origen.inventado", 1_000, 99)
        dao.marcarEliminada("origen.inventado", 1_000, 123)
        assertEquals(emptyList<SesionEntidad>(), dao.ultimas(30).first())
        assertEquals(99L, dao.sesion("origen.inventado", 1_000)!!.eliminadoMs)
        assertEquals(1, dao.segmentos("origen.inventado", 1_000).size)
    }
}

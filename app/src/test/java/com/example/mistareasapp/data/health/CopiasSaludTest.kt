package com.example.mistareasapp.data.health

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.test.core.app.ApplicationProvider
import com.example.mistareasapp.core.backup.CopiasSalud
import com.example.mistareasapp.core.backup.nombreCopiaSalud
import java.io.File
import java.time.LocalDateTime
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
import org.w3c.dom.Element
import javax.xml.parsers.DocumentBuilderFactory

@RunWith(RobolectricTestRunner::class)
class CopiasSaludTest {
    @get:Rule val carpeta = TemporaryFolder()
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val dao get() = SaludDatabase.obtener(context).dao()

    @After fun cerrar() = SaludDatabase.cerrar()

    private fun poner(etiqueta: String) = runBlocking { dao.etiquetar(EtiquetaEntidad("o", 1, etiqueta)) }
    private fun leer() = runBlocking { dao.etiqueta("o", 1)?.etiqueta }

    private fun copia(): File {
        val fichero = carpeta.newFile()
        assertNull(runBlocking { CopiasSalud.exportar(context) { fichero.outputStream() } })
        return fichero
    }

    private fun tareasFalsa(): File = context.getDatabasePath("tareas_db").apply {
        parentFile!!.mkdirs()
        writeText("contenido de tareas")
    }

    @Test fun `exportar y restaurar recupera los datos sin tocar tareas_db`() {
        val tareas = tareasFalsa()
        poner("Antes")
        val guardada = copia()
        poner("Después")
        val mensaje = runBlocking { CopiasSalud.restaurar(context) { guardada.inputStream() } }
        assertEquals("Copia de ejercicio restaurada.", mensaje)
        assertEquals("Antes", leer())
        assertArrayEquals("contenido de tareas".toByteArray(), tareas.readBytes())
        // La base que había se guardó antes
        assertEquals(1, CopiasSalud.carpeta(context).listFiles()!!.size)
    }

    @Test fun `un archivo que no vale se rechaza y no cambia nada`() {
        poner("Sigue")
        val noEsBase = carpeta.newFile().apply { writeText("hola") }
        val otraBase = File(carpeta.root, "otra.db").also { f ->
            SQLiteDatabase.openOrCreateDatabase(f, null).use { it.execSQL("CREATE TABLE habitos(id)"); it.version = 33 }
        }
        val incompleta = File(carpeta.root, "incompleta.db").also { f ->
            SQLiteDatabase.openOrCreateDatabase(f, null).use { it.execSQL("CREATE TABLE x(id)"); it.version = 1 }
        }
        listOf(noEsBase, otraBase, incompleta).forEach { fichero ->
            val mensaje = runBlocking { CopiasSalud.restaurar(context) { fichero.inputStream() } }
            assertTrue(mensaje.endsWith("No se ha cambiado nada."))
        }
        assertEquals("Sigue", leer())
        assertNull(CopiasSalud.carpeta(context).listFiles())
    }

    @Test fun `una copia valida pasa la validacion`() {
        poner("x")
        assertNull(CopiasSalud.motivoDeRechazo(copia()))
        assertNotNull(CopiasSalud.motivoDeRechazo(carpeta.newFile()))
    }

    @Test fun `los nombres llevan segundos`() {
        assertEquals("salud_2027-01-02_03-04-05.db", nombreCopiaSalud(LocalDateTime.of(2027, 1, 2, 3, 4, 5)))
    }

    @Test fun `dos restauraciones no se pisan la copia previa`() {
        poner("x")
        val guardada = copia()
        repeat(2) { runBlocking { CopiasSalud.restaurar(context) { guardada.inputStream() } } }
        assertEquals(2, CopiasSalud.carpeta(context).listFiles()!!.size)
    }

    private fun exclusiones(fichero: String, seccion: String): Set<String> {
        val documento = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(File("src/main/res/xml/$fichero"))
        val raiz = documento.getElementsByTagName(seccion).item(0) as Element
        val nodos = raiz.getElementsByTagName("exclude")
        return (0 until nodos.length).map { nodos.item(it) as Element }
            .map { "${it.getAttribute("domain")}:${it.getAttribute("path")}" }.toSet()
    }

    @Test fun `la copia de Android y el traspaso excluyen los datos de salud`() {
        val esperadas = listOf("", "-wal", "-shm", "-journal", ".importando").map { "database:salud_db$it" } + listOf(
            "file:ejercicio_estado.json", "file:ejercicio_estado.json.tmp",
            "file:ejercicio_sincro.json", "file:ejercicio_sincro.json.tmp",
            "file:backups_salud/", "external:backups_salud/",
            "file:bases_danadas_salud/", "external:bases_danadas_salud/"
        )
        listOf(
            "backup_rules.xml" to "full-backup-content",
            "data_extraction_rules.xml" to "cloud-backup",
            "data_extraction_rules.xml" to "device-transfer"
        ).forEach { (fichero, seccion) ->
            val hay = exclusiones(fichero, seccion)
            assertEquals("$fichero/$seccion", emptyList<String>(), esperadas.filter { it !in hay })
        }
    }
}

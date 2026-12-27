package com.example.mistareasapp.core.backup

import android.content.Context
import android.util.Log
import com.example.mistareasapp.core.health.AlmacenEjercicio
import com.example.mistareasapp.core.health.ImportadorEjercicio
import com.example.mistareasapp.data.baseRecuperada
import com.example.mistareasapp.data.health.NOMBRE_BASE_SALUD
import com.example.mistareasapp.data.health.SaludDatabase
import com.example.mistareasapp.data.health.TABLAS_SALUD
import com.example.mistareasapp.data.health.VERSION_SALUD
import com.example.mistareasapp.data.health.saludSana
import com.example.mistareasapp.data.health.sincro.SincroEjercicio
import com.example.mistareasapp.data.inspeccionarBase
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import kotlinx.coroutines.sync.withLock

/** Copias previas a una restauración. Excluida de la copia automática de Android: ver `res/xml`. */
const val CARPETA_COPIAS_SALUD = "backups_salud"

private val SEGUNDO = DateTimeFormatter.ofPattern("yyyy-MM-dd_HH-mm-ss")

fun nombreCopiaSalud(momento: LocalDateTime = LocalDateTime.now()) = "salud_${momento.format(SEGUNDO)}.db"

/** Las copias manuales de `salud_db`: fichero aparte, sin cifrar. No tocan `tareas_db`. */
object CopiasSalud {

    fun hayDatos(context: Context) = context.getDatabasePath(NOMBRE_BASE_SALUD).exists()

    fun carpeta(context: Context) =
        File(context.getExternalFilesDir(null) ?: context.filesDir, CARPETA_COPIAS_SALUD)

    fun motivoDeRechazo(fichero: File): String? =
        motivoDeRechazo(fichero, VERSION_SALUD, TABLAS_SALUD + "room_master_table", ::inspeccionarBase)

    /** Devuelve por qué no se ha guardado, o null si se ha guardado. */
    suspend fun exportar(context: Context, abrirDestino: () -> OutputStream?): String? =
        ImportadorEjercicio.cerrojo.withLock {
            if (!hayDatos(context)) return "Todavía no hay datos de ejercicio."
            if (!saludSana(context)) return "La base de ejercicio está dañada: no se puede copiar."
            try {
                // Cerrada, todo está en el fichero
                SaludDatabase.cerrar()
                val destino = checkNotNull(abrirDestino())
                destino.use { salida -> context.getDatabasePath(NOMBRE_BASE_SALUD).inputStream().use { it.copyTo(salida) } }
                null
            } catch (e: Exception) {
                Log.w("EJERCICIO", "Copia fallida: ${e.javaClass.simpleName}")
                "No se ha podido guardar la copia."
            }
        }

    /**
     * Sustituye `salud_db` por la copia. Antes comprueba que vale y guarda la actual; después se
     * vuelve a leer Health Connect desde cero, sin duplicar.
     */
    suspend fun restaurar(context: Context, abrirOrigen: () -> InputStream?): String =
        ImportadorEjercicio.cerrojo.withLock {
            val recibido = File(context.cacheDir, "restaurar_salud.db")
            var motivo: String? = null
            val resultado = try {
                importarConCopia(
                    validar = {
                        motivo = runCatching {
                            abrirOrigen()!!.use { entrada -> recibido.outputStream().use { entrada.copyTo(it) } }
                            motivoDeRechazo(recibido)
                        }.getOrElse { "No se ha podido leer el archivo." }
                        motivo
                    },
                    copiaPrevia = { copiaPrevia(context) },
                    sustituir = {
                        // Antes de tocar la base: si algo falla, solo se reenvía de más
                        SincroEjercicio.almacen(context).invalidar()
                        SaludDatabase.cerrar()
                        val destino = context.getDatabasePath(NOMBRE_BASE_SALUD)
                        destino.parentFile?.mkdirs()
                        sustituirBase(destino) { recibido.inputStream() }
                    }
                )
            } finally {
                recibido.delete()
            }
            if (resultado == ResultadoImportacion.IMPORTADA) {
                baseRecuperada(context, NOMBRE_BASE_SALUD)
                AlmacenEjercicio.de(context).releerTodo()
            }
            when (resultado) {
                ResultadoImportacion.IMPORTADA -> "Copia de ejercicio restaurada."
                ResultadoImportacion.RECHAZADA -> "$motivo\n\nNo se ha cambiado nada."
                ResultadoImportacion.SIN_COPIA ->
                    "No se ha podido guardar la base actual: no se ha restaurado nada."
                ResultadoImportacion.ERROR -> "No se ha podido restaurar: los datos siguen como estaban."
            }
        }

    /** La actual, a la carpeta de copias. Si no hay base, no hay nada que perder. */
    private fun copiaPrevia(context: Context): File? {
        val actual = context.getDatabasePath(NOMBRE_BASE_SALUD)
        if (!actual.exists()) return actual
        return runCatching {
            SaludDatabase.cerrar()
            copiarBaseSinSobrescribir(actual, carpeta(context).also { it.mkdirs() })
        }.getOrNull()
    }
}

package com.example.mistareasapp.data.habits

import android.content.Context
import android.util.Log
import android.widget.Toast
import com.example.mistareasapp.core.backup.reservarFichero
import com.example.mistareasapp.data.habits.migracion.construirCopia
import com.example.mistareasapp.data.habits.migracion.leerHabitosLocales
import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.time.Instant
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Qué iba a reescribir el histórico cuando se hizo la copia. */
enum class MotivoCopia(val texto: String) {
    EDITAR("Antes de editar un hábito"),
    PAUSA("Antes de cambiar una pausa"),
    BORRAR("Antes de borrar un hábito"),
    RESTAURAR("Antes de restaurar una copia"),
    IMPORTAR("Antes de importar")
}

data class CopiaLocal(val fichero: File, val creada: LocalDateTime, val motivo: MotivoCopia)

const val MAXIMO_COPIAS = 30
private val MARCA = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss-SSS")
private val NOMBRE = Regex("habitos_(\\d{8}-\\d{6}-\\d{3})_([a-z]+)(?:_(\\d+))?\\.json")

fun nombreCopia(creada: LocalDateTime, motivo: MotivoCopia) =
    "habitos_${creada.format(MARCA)}_${motivo.name.lowercase()}.json"

/** Las copias de la carpeta, la más reciente primero. */
fun listarCopias(carpeta: File): List<CopiaLocal> = carpeta.listFiles().orEmpty()
    .mapNotNull { fichero ->
        val (marca, motivo, sufijo) = NOMBRE.matchEntire(fichero.name)?.destructured ?: return@mapNotNull null
        val tipo = MotivoCopia.entries.firstOrNull { it.name.lowercase() == motivo } ?: return@mapNotNull null
        // Un fichero vacío es un nombre reservado que no llegó a escribirse
        if (fichero.length() == 0L) return@mapNotNull null
        CopiaLocal(fichero, LocalDateTime.parse(marca, MARCA), tipo) to (sufijo.toIntOrNull() ?: 1)
    }
    .sortedWith(compareByDescending<Pair<CopiaLocal, Int>> { it.first.creada }.thenByDescending { it.second })
    .map { it.first }

/** Escribe la copia entera o nada, y deja solo las [maximo] más recientes. */
fun guardarCopia(
    carpeta: File,
    contenido: String,
    creada: LocalDateTime,
    motivo: MotivoCopia,
    maximo: Int = MAXIMO_COPIAS
): File {
    check(carpeta.isDirectory || carpeta.mkdirs()) { "No se pudo crear la carpeta de copias" }
    val destino = reservarFichero(carpeta, nombreCopia(creada, motivo).removeSuffix(".json"), "json")
    val temporal = File(carpeta, "${destino.name}.tmp")
    try {
        temporal.writeText(contenido)
        // Solo se reemplaza el fichero vacío que se acaba de reservar
        Files.move(temporal.toPath(), destino.toPath(), StandardCopyOption.REPLACE_EXISTING)
    } catch (e: Exception) {
        temporal.delete()
        destino.delete()
        throw e
    }
    listarCopias(carpeta).drop(maximo).forEach { it.fichero.delete() }
    return destino
}

/**
 * Copias automáticas de las 7 tablas, en el almacenamiento privado de la app (se pierden al
 * desinstalar). Solo lee la base de datos.
 */
object CopiasHabitos {
    private var app: Context? = null

    fun iniciar(context: Context) {
        app = context.applicationContext
    }

    fun carpeta(context: Context) = File(context.filesDir, "habitos_copias")

    fun crear(context: Context, motivo: MotivoCopia): File = guardarCopia(
        carpeta(context),
        construirCopia(leerHabitosLocales(context), Instant.now().toString()),
        LocalDateTime.now(),
        motivo
    )

    /** false si no se ha podido: entonces no hay que hacer el cambio. */
    suspend fun antesDe(motivo: MotivoCopia): Boolean {
        val context = app ?: return false
        return try {
            withContext(Dispatchers.IO) { crear(context, motivo) }
            true
        } catch (e: Exception) {
            // Sin mensaje de la excepción en el log: podría contener datos de hábitos
            Log.w("HABITOS_COPIA", "Error: ${e.javaClass.simpleName}")
            withContext(Dispatchers.Main) {
                Toast.makeText(context, "No se ha podido hacer la copia de seguridad: no se ha cambiado nada", Toast.LENGTH_LONG).show()
            }
            false
        }
    }
}

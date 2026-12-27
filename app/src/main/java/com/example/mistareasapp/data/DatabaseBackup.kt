package com.example.mistareasapp.data

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.widget.Toast
import com.example.mistareasapp.core.backup.BackupAutoWorker
import com.example.mistareasapp.core.backup.ETIQUETA_IMPORTAR
import com.example.mistareasapp.core.backup.ResultadoImportacion
import com.example.mistareasapp.core.backup.copiarBaseSinSobrescribir
import com.example.mistareasapp.core.backup.copiasSobrantes
import com.example.mistareasapp.core.backup.importarConCopia
import com.example.mistareasapp.core.backup.motivoDeRechazo
import com.example.mistareasapp.core.backup.sustituirBase
import com.example.mistareasapp.data.habits.CopiasHabitos
import com.example.mistareasapp.data.habits.MotivoCopia
import java.io.File

object DatabaseBackup {
    private const val TAG = "DatabaseBackup"
    private const val DB_NAME = "tareas_db"

    // Tablas internas de SQLite/Room que NUNCA deben tocarse en el restore.
    private val TABLAS_SISTEMA = setOf("sqlite_sequence", "android_metadata", "room_master_table")

    // ── Tablas por módulo ─────────────────────────────────────────────────────
    // NOTA: los nombres deben coincidir exactamente con los @Entity(tableName=...) de Room.

    // Tareas: tareas_table y categorias_table
    val TABLAS_TAREAS = listOf("categorias_table", "tareas_table")

    // Hábitos: orden de BORRADO (hijos primero para respetar FK aunque FK esté OFF)
    val TABLAS_HABITOS = listOf(
        "habitos_pausas", "habitos_versiones", "tareas_habito_historial",
        "habitos_historial", "habitos_tareas_especificas", "habitos", "habitos_categorias"
    )
    // Hábitos: orden de INSERCIÓN (padres primero)
    private val TABLAS_HABITOS_INSERT = listOf(
        "habitos_categorias", "habitos", "habitos_tareas_especificas",
        "habitos_historial", "tareas_habito_historial", "habitos_versiones", "habitos_pausas"
    )

    // Lista de la Compra: orden de BORRADO (hijos primero)
    val TABLAS_LISTA = listOf(
        "lista_items", "lista_productos", "lista_categorias_producto", "lista_lugares"
    )
    // Lista de la Compra: orden de INSERCIÓN (padres primero)
    private val TABLAS_LISTA_INSERT = listOf(
        "lista_lugares", "lista_categorias_producto", "lista_productos", "lista_items"
    )

    // Exportar e importar se llaman desde un hilo de fondo: un Toast ahí cierra la app
    private fun avisar(context: Context, texto: String, duracion: Int) {
        Handler(Looper.getMainLooper()).post { Toast.makeText(context, texto, duracion).show() }
    }

    // Aquí la copia no bloquea: restaurar la base entera es también la salida si la actual está dañada
    private fun copiarHabitosAntes(context: Context) {
        // Con la base dañada, leerla con Room podría borrarla; la copia .db completa ya la conserva
        if (!baseSana(context.getDatabasePath(DB_NAME))) return
        runCatching { CopiasHabitos.crear(context, MotivoCopia.RESTAURAR) }
            .onFailure { Log.w(TAG, "Sin copia previa de hábitos: ${it.javaClass.simpleName}") }
    }

    // ── Export/Import manual (SAF — compatibilidad existente) ─────────────────

    fun exportDatabase(context: Context, destinationUri: Uri) {
        try {
            val db = AppDatabase.getDatabase(context)
            db.close()
            AppDatabase.resetearInstancia()
            val dbFile: File = context.getDatabasePath(DB_NAME)
            context.contentResolver.openOutputStream(destinationUri)?.use { output ->
                dbFile.inputStream().use { it.copyTo(output) }
            }
            Log.d(TAG, "Backup SAF guardado en ${destinationUri.path}")
            avisar(context, "Backup realizado correctamente", Toast.LENGTH_SHORT)
        } catch (e: Exception) {
            Log.e(TAG, "Error en export SAF: ${e.message}")
            avisar(context, "Error en backup: ${e.message}", Toast.LENGTH_SHORT)
        }
    }

    /** [mensaje] explica al usuario qué ha pasado cuando no se ha hecho. */
    data class Importacion(val resultado: ResultadoImportacion, val mensaje: String)

    private fun rechazo(fichero: File): String? = motivoDeRechazo(fichero, VERSION_BASE, ::inspeccionarBase)

    // Sustituye la base entera: el archivo tiene que valer y sin una copia completa previa no se hace
    fun importDatabase(context: Context, sourceUri: Uri): Importacion {
        // Se lee una sola vez: lo que se comprueba es exactamente lo que se instala
        val recibido = File(context.cacheDir, "importar.db")
        var motivo: String? = null
        val resultado = try {
            importarConCopia(
                validar = {
                    motivo = runCatching {
                        context.contentResolver.openInputStream(sourceUri)!!.use { entrada ->
                            recibido.outputStream().use { entrada.copyTo(it) }
                        }
                        rechazo(recibido)
                    }.getOrElse { "No se ha podido leer el archivo." }
                    motivo
                },
                copiaPrevia = { crearBackupSeguridad(context, ETIQUETA_IMPORTAR) },
                sustituir = {
                    copiarHabitosAntes(context)
                    AppDatabase.cerrar()
                    sustituirBase(context.getDatabasePath(DB_NAME)) { recibido.inputStream() }
                }
            )
        } finally {
            recibido.delete()
        }
        val mensaje = when (resultado) {
            ResultadoImportacion.IMPORTADA -> "Importación completada"
            ResultadoImportacion.RECHAZADA -> "$motivo\n\nNo se ha cambiado nada."
            ResultadoImportacion.SIN_COPIA -> "No se ha podido hacer la copia de seguridad: no se ha importado nada."
            ResultadoImportacion.ERROR -> "No se ha podido importar el archivo: los datos siguen como estaban."
        }
        if (resultado == ResultadoImportacion.IMPORTADA) baseRecuperada(context, DB_NAME)
        else Log.w(TAG, "Importación: $resultado")
        return Importacion(resultado, mensaje)
    }

    // ── Restaurar una copia ───────────────────────────────────────────────────

    /**
     * Restaura la copia [archivo], entera o solo [tablas]. Devuelve por qué no se ha hecho, sin haber
     * tocado nada, o null si se ha restaurado.
     */
    fun restaurar(context: Context, archivo: File, tablas: List<String>? = null): String? {
        rechazo(archivo)?.let { return "$it\n\nNo se ha cambiado nada." }
        val dbFile = context.getDatabasePath(DB_NAME)
        val sana = baseSana(dbFile)
        if (!sana && tablas != null) {
            return "La base actual está dañada: usa «Restaurar todo».\n\nNo se ha cambiado nada."
        }
        // Aquí la copia no bloquea: restaurar la base entera es también la salida si la actual está dañada
        crearBackupSeguridad(context)
        when {
            tablas != null -> restaurarTablas(context, archivo, tablas)
            sana -> restaurarDesdeArchivo(context, archivo)
            else -> {
                // Una base dañada no admite borrar e insertar: se cambia el fichero por la copia
                AppDatabase.cerrar()
                sustituirBase(dbFile) { archivo.inputStream() }
            }
        }
        baseRecuperada(context, DB_NAME)
        return null
    }

    // ── Backup de seguridad (a carpeta propia de la app) ──────────────────────

    fun crearBackupSeguridad(context: Context, etiqueta: String? = null): File? {
        return try {
            AppDatabase.cerrar()
            val dbFile = context.getDatabasePath(DB_NAME)
            val backupDir = BackupAutoWorker.getBackupDir(context).also { it.mkdirs() }
            val dest = copiarBaseSinSobrescribir(dbFile, backupDir, etiqueta = etiqueta)
            if (etiqueta != null) copiasSobrantes(backupDir).forEach { it.delete() }
            Log.d(TAG, "Backup de seguridad creado: ${dest.name} (${dest.length()} bytes)")
            dest
        } catch (e: Exception) {
            Log.e(TAG, "Error creando backup de seguridad: ${e.message}")
            null
        }
    }

    // ── Restaurar todo — usa ATTACH DATABASE con descubrimiento dinámico ──────
    //
    // Se descubren las tablas de usuario desde el backup (sqlite_master) en lugar
    // de usar una lista fija. Esto garantiza que el restore incluye TODAS las
    // tablas presentes en el backup, sin depender de que la lista de constantes
    // esté actualizada. Las tablas del sistema (room_master_table, android_metadata,
    // sqlite_sequence) se excluyen para no romper el esquema Room del DB actual.

    private fun restaurarDesdeArchivo(context: Context, backupFile: File) {
        require(backupFile.exists()) { "Fichero de backup no encontrado: ${backupFile.absolutePath}" }
        require(backupFile.length() > 0) { "Fichero de backup vacío: ${backupFile.name}" }

        val tablasBackup = obtenerTablasUsuario(backupFile)
        Log.d(TAG, "RESTORE TODO — backup: ${backupFile.name} (${backupFile.length()} bytes)")
        Log.d(TAG, "RESTORE TODO — tablas en backup: $tablasBackup")

        if (tablasBackup.isEmpty()) {
            throw IllegalStateException("El backup '${backupFile.name}' no contiene tablas de usuario")
        }

        copiarHabitosAntes(context)
        val db = AppDatabase.getDatabase(context)
        db.close()
        AppDatabase.resetearInstancia()

        val dbFile = context.getDatabasePath(DB_NAME)
        val currDb = SQLiteDatabase.openDatabase(dbFile.path, null, SQLiteDatabase.OPEN_READWRITE)
        currDb.use { curr ->
            curr.execSQL("PRAGMA foreign_keys = OFF")
            curr.execSQL("ATTACH DATABASE '${backupFile.absolutePath}' AS src")
            curr.beginTransaction()
            try {
                // Borrar todas las tablas de usuario de la BD actual que existan en el backup
                tablasBackup.forEach { tabla ->
                    if (tablaExisteEnSchema(curr, tabla, "main")) {
                        curr.execSQL("DELETE FROM main.`$tabla`")
                        Log.d(TAG, "RESTORE TODO — borrado: $tabla")
                    } else {
                        Log.w(TAG, "RESTORE TODO — tabla '$tabla' no existe en BD actual, se omite borrado")
                    }
                }
                // Insertar desde el backup
                var insertadas = 0
                tablasBackup.forEach { tabla ->
                    if (tablaExisteEnSchema(curr, tabla, "main")) {
                        curr.execSQL("INSERT INTO main.`$tabla` SELECT * FROM src.`$tabla`")
                        val count = curr.rawQuery("SELECT changes()", null).use { c ->
                            if (c.moveToFirst()) c.getInt(0) else 0
                        }
                        Log.d(TAG, "RESTORE TODO — insertado: $tabla ($count filas)")
                        insertadas++
                    } else {
                        Log.w(TAG, "RESTORE TODO — tabla '$tabla' del backup no existe en BD actual, se omite inserción")
                    }
                }
                curr.setTransactionSuccessful()
                Log.d(TAG, "RESTORE TODO — completado: $insertadas tablas restauradas de ${tablasBackup.size}")
            } catch (e: Exception) {
                Log.e(TAG, "RESTORE TODO — error durante transacción: ${e.message}", e)
                throw e
            } finally {
                curr.endTransaction()
            }
            curr.execSQL("DETACH DATABASE src")
            curr.execSQL("PRAGMA foreign_keys = ON")
        }
    }

    // ── Restaurar parcial por módulo usando ATTACH DATABASE ───────────────────

    private fun restaurarTablas(context: Context, backupFile: File, tablas: List<String>) {
        require(backupFile.exists()) { "Fichero de backup no encontrado: ${backupFile.absolutePath}" }

        Log.d(TAG, "RESTORE PARCIAL — backup: ${backupFile.name}, módulo: $tablas")

        if (tablas.any { it in TABLAS_HABITOS }) copiarHabitosAntes(context)
        val db = AppDatabase.getDatabase(context)
        db.close()
        AppDatabase.resetearInstancia()

        val dbFile = context.getDatabasePath(DB_NAME)
        val currDb = SQLiteDatabase.openDatabase(dbFile.path, null, SQLiteDatabase.OPEN_READWRITE)
        currDb.use { curr ->
            curr.execSQL("PRAGMA foreign_keys = OFF")
            curr.execSQL("ATTACH DATABASE '${backupFile.absolutePath}' AS src")
            curr.beginTransaction()
            try {
                val ordenBorrado  = ordenadoParaBorrado(tablas)
                val ordenInsercion = ordenadoParaInsercion(tablas)

                // Borrar en orden (hijos primero)
                ordenBorrado.forEach { tabla ->
                    val enSrc  = tablaExisteEnSchema(curr, tabla, "src")
                    val enMain = tablaExisteEnSchema(curr, tabla, "main")
                    when {
                        !enMain -> Log.w(TAG, "RESTORE PARCIAL — '$tabla' no existe en BD actual, se omite borrado")
                        !enSrc  -> Log.w(TAG, "RESTORE PARCIAL — '$tabla' no existe en backup, se omite borrado")
                        else    -> {
                            curr.execSQL("DELETE FROM main.`$tabla`")
                            Log.d(TAG, "RESTORE PARCIAL — borrado: $tabla")
                        }
                    }
                }

                // Insertar en orden (padres primero)
                var insertadas = 0
                ordenInsercion.forEach { tabla ->
                    val enSrc  = tablaExisteEnSchema(curr, tabla, "src")
                    val enMain = tablaExisteEnSchema(curr, tabla, "main")
                    when {
                        !enSrc  -> Log.w(TAG, "RESTORE PARCIAL — '$tabla' no existe en backup, se omite inserción")
                        !enMain -> Log.w(TAG, "RESTORE PARCIAL — '$tabla' no existe en BD actual, se omite inserción")
                        else    -> {
                            curr.execSQL("INSERT INTO main.`$tabla` SELECT * FROM src.`$tabla`")
                            val count = curr.rawQuery("SELECT changes()", null).use { c ->
                                if (c.moveToFirst()) c.getInt(0) else 0
                            }
                            Log.d(TAG, "RESTORE PARCIAL — insertado: $tabla ($count filas)")
                            insertadas++
                        }
                    }
                }
                curr.setTransactionSuccessful()
                Log.d(TAG, "RESTORE PARCIAL — completado: $insertadas/${ordenInsercion.size} tablas restauradas")
            } catch (e: Exception) {
                Log.e(TAG, "RESTORE PARCIAL — error durante transacción: ${e.message}", e)
                throw e
            } finally {
                curr.endTransaction()
            }
            curr.execSQL("DETACH DATABASE src")
            curr.execSQL("PRAGMA foreign_keys = ON")
        }
    }

    // ── Reinicio de la app ────────────────────────────────────────────────────

    fun reiniciarApp(context: Context) {
        val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
            addFlags(android.content.Intent.FLAG_ACTIVITY_CLEAR_TASK or android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        android.os.Process.killProcess(android.os.Process.myPid())
    }

    // ── Helpers privados ──────────────────────────────────────────────────────

    // Devuelve los nombres de tablas de usuario en un archivo SQLite,
    // excluyendo las tablas internas del sistema y de Room.
    private fun obtenerTablasUsuario(archivo: File): List<String> {
        return try {
            SQLiteDatabase.openDatabase(archivo.path, null, SQLiteDatabase.OPEN_READONLY).use { db ->
                db.rawQuery(
                    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
                    null
                ).use { cursor ->
                    val nombres = mutableListOf<String>()
                    while (cursor.moveToNext()) {
                        val nombre = cursor.getString(0)
                        if (nombre !in TABLAS_SISTEMA) nombres.add(nombre)
                    }
                    nombres
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error leyendo tablas del backup '${archivo.name}': ${e.message}")
            emptyList()
        }
    }

    private fun tablaExisteEnSchema(db: SQLiteDatabase, tabla: String, schema: String): Boolean {
        return try {
            db.rawQuery(
                "SELECT 1 FROM $schema.sqlite_master WHERE type='table' AND name=?",
                arrayOf(tabla)
            ).use { it.moveToFirst() }
        } catch (e: Exception) {
            Log.e(TAG, "Error verificando tabla '$tabla' en schema '$schema': ${e.message}")
            false
        }
    }

    private fun ordenadoParaBorrado(tablas: List<String>): List<String> {
        val todoOrdenBorrado = TABLAS_HABITOS + TABLAS_LISTA + TABLAS_TAREAS
        return todoOrdenBorrado.filter { it in tablas }
    }

    private fun ordenadoParaInsercion(tablas: List<String>): List<String> {
        val todoOrdenInsercion = TABLAS_HABITOS_INSERT + TABLAS_LISTA_INSERT + TABLAS_TAREAS.reversed()
        return todoOrdenInsercion.filter { it in tablas }
    }
}

package com.example.mistareasapp.data

import android.content.Context
import android.util.Log
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.sqlite.db.SupportSQLiteOpenHelper
import androidx.sqlite.db.framework.FrameworkSQLiteOpenHelperFactory
import com.example.mistareasapp.core.backup.BaseDanada
import com.example.mistareasapp.core.backup.baseDanada
import com.example.mistareasapp.core.backup.conservarDanada
import com.example.mistareasapp.core.backup.olvidarDanada
import java.io.File

// Room y Android, ante una base dañada, BORRAN el fichero. Todo lo de aquí sirve para cualquier base:
// basta con `.openHelperFactory(AperturaSinBorrado(context))` al construirla.

// Las de salud van aparte para poder excluirlas de la copia automática de Android
private fun carpetaDeCopias(context: Context, nombreBase: String) = File(
    context.getExternalFilesDir(null) ?: context.filesDir,
    if (nombreBase == "salud_db") "bases_danadas_salud" else "bases_danadas"
)

fun registrarBaseDanada(context: Context, nombreBase: String) {
    Log.e("BASE_DANADA", "Base dañada: $nombreBase. Se conserva y se guarda una copia")
    runCatching { conservarDanada(context.getDatabasePath(nombreBase), context.filesDir, carpetaDeCopias(context, nombreBase)) }
        .onFailure { Log.e("BASE_DANADA", "No se pudo registrar: ${it.javaClass.simpleName}") }
}

fun baseDanadaPendiente(context: Context, nombreBase: String): BaseDanada? =
    baseDanada(context.filesDir, nombreBase)

fun baseRecuperada(context: Context, nombreBase: String) = olvidarDanada(context.filesDir, nombreBase)

/** La apertura normal de Room, cambiando solo lo que hace ante una base dañada. */
class AperturaSinBorrado(context: Context) : SupportSQLiteOpenHelper.Factory {
    private val app = context.applicationContext

    override fun create(configuration: SupportSQLiteOpenHelper.Configuration): SupportSQLiteOpenHelper {
        val room = configuration.callback
        val callback = object : SupportSQLiteOpenHelper.Callback(room.version) {
            override fun onConfigure(db: SupportSQLiteDatabase) = room.onConfigure(db)
            override fun onCreate(db: SupportSQLiteDatabase) = room.onCreate(db)
            override fun onUpgrade(db: SupportSQLiteDatabase, oldVersion: Int, newVersion: Int) =
                room.onUpgrade(db, oldVersion, newVersion)
            override fun onDowngrade(db: SupportSQLiteDatabase, oldVersion: Int, newVersion: Int) =
                room.onDowngrade(db, oldVersion, newVersion)
            override fun onOpen(db: SupportSQLiteDatabase) = room.onOpen(db)
            override fun onCorruption(db: SupportSQLiteDatabase) {
                configuration.name?.let { registrarBaseDanada(app, it) }
            }
        }
        return FrameworkSQLiteOpenHelperFactory().create(
            SupportSQLiteOpenHelper.Configuration(
                configuration.context, configuration.name, callback,
                configuration.useNoBackupDirectory, false
            )
        )
    }
}

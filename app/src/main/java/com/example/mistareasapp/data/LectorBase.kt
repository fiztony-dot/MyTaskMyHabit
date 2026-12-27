package com.example.mistareasapp.data

import android.database.DatabaseErrorHandler
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteDatabaseCorruptException
import com.example.mistareasapp.core.backup.DatosBase
import java.io.File

// El gestor por defecto de Android BORRA el fichero cuando lo ve dañado: aquí no se hace nada
private val SIN_BORRAR = DatabaseErrorHandler { }

private fun <T> abrir(fichero: File, modo: Int, usar: (SQLiteDatabase) -> T): T = SQLiteDatabase.openDatabase(
    fichero.path, null, modo or SQLiteDatabase.NO_LOCALIZED_COLLATORS, SIN_BORRAR
).use(usar)

private fun integra(db: SQLiteDatabase) = db.rawQuery("PRAGMA integrity_check", null).use {
    it.moveToFirst() && it.getString(0) == "ok"
}

fun inspeccionarBase(fichero: File): DatosBase = abrir(fichero, SQLiteDatabase.OPEN_READONLY) { db ->
    val tablas = db.rawQuery("SELECT name FROM sqlite_master WHERE type='table'", null).use { c ->
        buildSet { while (c.moveToNext()) add(c.getString(0)) }
    }
    DatosBase(integra(db), db.version, tablas)
}

/** Si la base en uso se puede leer entera. En lectura y escritura para que recupere su diario. */
fun baseSana(fichero: File): Boolean =
    fichero.exists() && runCatching { abrir(fichero, SQLiteDatabase.OPEN_READWRITE, ::integra) }.getOrDefault(false)

/** Como [baseSana], pero un fallo que no sea de daño (base ocupada, sin espacio) no cuenta como daño. */
fun pasaIntegridad(fichero: File): Boolean = try {
    abrir(fichero, SQLiteDatabase.OPEN_READWRITE, ::integra)
} catch (e: SQLiteDatabaseCorruptException) {
    false
}

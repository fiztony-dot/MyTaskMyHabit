package com.example.mistareasapp.data.habits.migracion

import android.content.Context
import android.database.Cursor
import com.example.mistareasapp.data.AppDatabase

/** Lee las 7 tablas tal cual están, en una sola transacción. Solo hace SELECT. */
fun leerHabitosLocales(context: Context, enTransaccion: Boolean = true): DatosLocales {
    // Sin transacción no se retiene la base: la usa la sincronización para no frenar el marcado
    val db = AppDatabase.getDatabase(context).openHelper.writableDatabase
    if (enTransaccion) db.beginTransactionNonExclusive()
    try {
        return TablaHabitos.entries.associate { tabla ->
            tabla.local to db.query("SELECT * FROM \"${tabla.local}\"").use { cursor ->
                buildList {
                    while (cursor.moveToNext()) {
                        add((0 until cursor.columnCount).associate { i ->
                            cursor.getColumnName(i) to when (cursor.getType(i)) {
                                Cursor.FIELD_TYPE_NULL -> null
                                Cursor.FIELD_TYPE_INTEGER -> cursor.getLong(i)
                                Cursor.FIELD_TYPE_FLOAT -> cursor.getDouble(i)
                                else -> cursor.getString(i)
                            }
                        })
                    }
                }
            }
        }
    } finally {
        if (enTransaccion) db.endTransaction()
    }
}

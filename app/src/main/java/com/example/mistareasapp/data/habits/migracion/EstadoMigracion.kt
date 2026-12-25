package com.example.mistareasapp.data.habits.migracion

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.map

private val Context.migracionStore by preferencesDataStore(name = "habitos_migracion")

/** Fecha y contadores de la última subida y verificación. Fuera de Room a propósito. */
object EstadoMigracion {
    private val SUBIDA = stringPreferencesKey("ultima_subida")
    private val VERIFICACION = stringPreferencesKey("ultima_verificacion")

    fun ultimaSubida(context: Context) = context.migracionStore.data.map { it[SUBIDA] }
    fun ultimaVerificacion(context: Context) = context.migracionStore.data.map { it[VERIFICACION] }

    suspend fun guardarSubida(context: Context, resumen: String) {
        context.migracionStore.edit { it[SUBIDA] = resumen }
    }

    suspend fun guardarVerificacion(context: Context, resumen: String) {
        context.migracionStore.edit { it[VERIFICACION] = resumen }
    }
}

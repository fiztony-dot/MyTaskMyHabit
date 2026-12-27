package com.example.mistareasapp.core.notifications.tasks

import android.content.Context
import com.example.mistareasapp.data.tasks.Prioridad
import com.example.mistareasapp.data.tasks.Tarea
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.encodeToString
import kotlinx.serialization.decodeFromString
import java.time.LocalDate
import java.time.LocalTime

@Serializable
data class PasoMostradoEntry(
    val tareaId: Int,
    val triggerMs: Long
)

@Serializable
data class NotifCacheEntry(
    val id: Int,
    val titulo: String,
    val fechaLimite: String,
    val horaLimite: String?,
    val prioridad: String,
    val descripcion: String? = null
)

fun NotifCacheEntry.toTarea(): Tarea = Tarea(
    id = id,
    titulo = titulo,
    descripcion = descripcion,
    fechaLimite = try { LocalDate.parse(fechaLimite) } catch (_: Exception) { null },
    horaLimite = horaLimite?.let { try { LocalTime.parse(it) } catch (_: Exception) { null } },
    prioridad = try { Prioridad.valueOf(prioridad) } catch (_: Exception) { Prioridad.MEDIA }
)

object NotificationCache {
    private const val PREFS = "notif_cache_prefs"
    private const val KEY = "notif_programadas"
    private const val PREFIX_BASE_POSPUESTA = "base_pospuesta_"
    private val json = Json { ignoreUnknownKeys = true }

    fun guardar(context: Context, entry: NotifCacheEntry) {
        val lista = obtenerTodos(context).toMutableList()
        lista.removeAll { it.id == entry.id }
        lista.add(entry)
        guardar(context, lista)
    }

    fun eliminar(context: Context, tareaId: Int) {
        val lista = obtenerTodos(context).toMutableList()
        lista.removeAll { it.id == tareaId }
        guardar(context, lista)
        eliminarBasePospuesta(context, tareaId)
    }

    fun obtenerTodos(context: Context): List<NotifCacheEntry> {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY, "[]") ?: "[]"
        return try { json.decodeFromString(raw) } catch (_: Exception) { emptyList() }
    }

    // --- Base pospuesta (almacenada por separado, no en JSON) ---

    fun guardarBasePospuesta(context: Context, tareaId: Int, baseMs: Long) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putLong("$PREFIX_BASE_POSPUESTA$tareaId", baseMs).apply()
    }

    fun obtenerBasePospuesta(context: Context, tareaId: Int): Long? {
        val ms = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getLong("$PREFIX_BASE_POSPUESTA$tareaId", -1L)
        return if (ms == -1L) null else ms
    }

    fun eliminarBasePospuesta(context: Context, tareaId: Int) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().remove("$PREFIX_BASE_POSPUESTA$tareaId").apply()
    }

    // --- Pasos ya mostrados (evita duplicados en la conciliación) ---

    private const val KEY_PASOS_MOSTRADOS = "pasos_mostrados"
    private val SIETE_DIAS_MS = 7 * 24 * 60 * 60_000L

    fun registrarPasoMostrado(context: Context, tareaId: Int, triggerMs: Long) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_PASOS_MOSTRADOS, "[]") ?: "[]"
        val lista = try { json.decodeFromString<List<PasoMostradoEntry>>(raw) } catch (_: Exception) { emptyList() }
        val ahora = System.currentTimeMillis()
        val nueva = lista
            .filter { ahora - it.triggerMs < SIETE_DIAS_MS }
            .toMutableList()
        nueva.removeAll { it.tareaId == tareaId && it.triggerMs == triggerMs }
        nueva.add(PasoMostradoEntry(tareaId, triggerMs))
        prefs.edit().putString(KEY_PASOS_MOSTRADOS, json.encodeToString(nueva)).apply()
    }

    fun fueEstePasoMostrado(context: Context, tareaId: Int, triggerMs: Long): Boolean {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY_PASOS_MOSTRADOS, "[]") ?: "[]"
        val lista = try { json.decodeFromString<List<PasoMostradoEntry>>(raw) } catch (_: Exception) { emptyList() }
        return lista.any { it.tareaId == tareaId && it.triggerMs == triggerMs }
    }

    private fun guardar(context: Context, lista: List<NotifCacheEntry>) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putString(KEY, json.encodeToString(lista)).apply()
    }
}

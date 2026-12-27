package com.example.mistareasapp.core.notifications.tasks

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.util.Log
import com.example.mistareasapp.core.network.ApiClient
import com.example.mistareasapp.core.network.TareasApiRepository
import com.example.mistareasapp.data.tasks.Tarea
import java.time.ZoneId

object ConciliadorAlarmas {

    // Cargado desde la API — para usar en el worker periódico y en BootReceiver
    suspend fun conciliar(context: Context) {
        ApiClient.initFromStorage(context)
        val tareas = TareasApiRepository.obtenerPendientes()
        Log.d("SINCRONIZAR_WORKER", "📋 Tareas pendientes cargadas: ${tareas.size}")
        conciliarConLista(context, tareas)
    }

    // Usado por el ViewModel cuando ya tiene la lista en memoria
    fun conciliarConLista(context: Context, tareas: List<Tarea>) {
        if (tareas.isEmpty()) return

        val cacheEntries = NotificationCache.obtenerTodos(context)
        val cacheMap = cacheEntries.associateBy { it.id }
        val tareaIds = tareas.map { it.id }.toSet()
        val ahora = System.currentTimeMillis()
        var reprogramadas = 0
        var avisosPercidos = 0

        Log.d("CONCILIADOR", "🔍 Conciliando ${tareas.size} tareas — caché: ${cacheEntries.size} entradas")

        // Cancelar alarmas de tareas que ya no están en la lista (borradas o completadas externamente)
        cacheEntries
            .filter { it.id !in tareaIds }
            .forEach { entry ->
                Log.d("CONCILIADOR", "🗑️ Tarea ${entry.id} '${entry.titulo}': no está en la lista → cancelar")
                NotificationHelper.cancelarNotificacion(context, entry.id)
            }

        tareas.forEach { tarea ->
            if (tarea.estaCompletada || tarea.fechaLimite == null) {
                Log.d("CONCILIADOR", "⏭️ Tarea ${tarea.id} '${tarea.titulo}': completada=${tarea.estaCompletada} sinFecha=${tarea.fechaLimite==null} → cancelar")
                NotificationHelper.cancelarNotificacion(context, tarea.id)
                return@forEach
            }

            val entry = cacheMap[tarea.id]
            val baseMs = NotificationCache.obtenerBasePospuesta(context, tarea.id)
                ?: tarea.fechaLimite.atTime(tarea.horaLimite ?: java.time.LocalTime.of(9, 0))
                    .atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()

            // Si la fecha u hora cambiaron, limpiar base pospuesta (ya no aplica a la nueva fecha)
            if (entry != null &&
                (entry.fechaLimite != tarea.fechaLimite.toString() ||
                 entry.horaLimite != tarea.horaLimite?.toString())) {
                Log.d("CONCILIADOR", "📅 Tarea ${tarea.id}: fecha/hora cambiadas → limpiando base pospuesta")
                NotificationCache.eliminarBasePospuesta(context, tarea.id)
            }

            // Reprogramar solo si algo cambió o no hay alarma activa pendiente
            val motivoReprogramar = when {
                entry == null -> "nueva tarea, sin caché"
                entry.fechaLimite != tarea.fechaLimite.toString() -> "fechaLimite cambió"
                entry.horaLimite != tarea.horaLimite?.toString() -> "horaLimite cambió"
                entry.prioridad != tarea.prioridad.name -> "prioridad cambió (${entry.prioridad}→${tarea.prioridad.name})"
                !tieneAlarmaPendiente(context, tarea.id) -> "sin alarma pendiente"
                else -> null
            }

            if (motivoReprogramar != null) {
                val baseLdt = java.time.Instant.ofEpochMilli(baseMs).atZone(java.time.ZoneId.systemDefault()).toLocalDateTime()
                val enVentana = SecuenciaAvisos.estaEnVentana(baseMs)
                val ventanaNote = if (enVentana) " → ventana silenciosa → 08:00" else ""
                Log.d("CONCILIADOR", "⏰ Tarea ${tarea.id} '${tarea.titulo}': reprogramar — $motivoReprogramar (base=$baseLdt$ventanaNote)")
                NotificationHelper.programarNotificacion(context, tarea)
                reprogramadas++
            } else {
                Log.d("CONCILIADOR", "✓ Tarea ${tarea.id} '${tarea.titulo}': alarma OK sin cambios")
            }

            // Aviso perdido: mostrar el último paso de los últimos 60 min si no fue mostrado
            if (mostrarAvisoPerdidoSiProcede(context, tarea, baseMs, ahora)) avisosPercidos++
        }

        Log.d("CONCILIADOR", "✅ Fin conciliación — reprogramadas=$reprogramadas avisosPerdidos=$avisosPercidos")
    }

    private fun tieneAlarmaPendiente(context: Context, tareaId: Int): Boolean {
        val intent = Intent(context, NotificacionReceiver::class.java)
        val flags = PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        return (0..1).any { tipo ->
            PendingIntent.getBroadcast(context, tareaId * 10 + tipo, intent, flags) != null
        }
    }

    private fun mostrarAvisoPerdidoSiProcede(context: Context, tarea: Tarea, baseMs: Long, ahora: Long): Boolean {
        val ventana = 60 * 60_000L
        val zona = ZoneId.systemDefault()
        val secuencia = SecuenciaAvisos.calcular(tarea.prioridad, baseMs)

        // Log and skip steps that fell within the silent window
        val enVentanaSilenciosa = secuencia.filter {
            it.triggerMs < ahora && it.triggerMs >= ahora - ventana &&
            SecuenciaAvisos.estaEnVentana(it.triggerMs, zona)
        }
        enVentanaSilenciosa.forEach { p ->
            val horaOriginal = java.time.Instant.ofEpochMilli(p.triggerMs).atZone(zona).toLocalTime()
            Log.d("CONCILIADOR", "🔇 Tarea ${tarea.id} '${tarea.titulo}': paso ${p.indice} (${p.fase}) a las $horaOriginal — ventana silenciosa, descartado")
        }

        val pasoPerdido = secuencia
            .filter { it.triggerMs < ahora && it.triggerMs >= ahora - ventana }
            .filterNot { SecuenciaAvisos.estaEnVentana(it.triggerMs, zona) }
            .lastOrNull { !NotificationCache.fueEstePasoMostrado(context, tarea.id, it.triggerMs) }

        if (pasoPerdido == null) {
            val enVentana = secuencia.filter { it.triggerMs < ahora && it.triggerMs >= ahora - ventana }
                .filterNot { SecuenciaAvisos.estaEnVentana(it.triggerMs, zona) }
            if (enVentana.isNotEmpty()) {
                Log.d("CONCILIADOR", "✓ Tarea ${tarea.id} '${tarea.titulo}': ${enVentana.size} paso(s) en ventana ya mostrado(s)")
            }
            return false
        }

        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(
            tarea.id * 10,
            TareasNotificationChannel.construirNotificacion(
                context, tarea.id, tarea.titulo, tarea.fechaLimite, tarea.horaLimite,
                tarea.descripcion, pasoPerdido, tarea.prioridad, baseMs
            )
        )
        NotificationCache.registrarPasoMostrado(context, tarea.id, pasoPerdido.triggerMs)
        Log.d("CONCILIADOR", "⚡ Aviso perdido: '${tarea.titulo}' paso ${pasoPerdido.indice} (${pasoPerdido.fase}) triggerMs=${java.time.Instant.ofEpochMilli(pasoPerdido.triggerMs).atZone(zona).toLocalDateTime()}")
        return true
    }
}

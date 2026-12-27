package com.example.mistareasapp.core.notifications.tasks

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.work.WorkManager
import com.example.mistareasapp.data.tasks.Tarea
import java.time.LocalTime
import java.time.ZoneId
import java.util.Date

object NotificationHelper {

    fun programarNotificacion(context: Context, tarea: Tarea) {
        val fecha = tarea.fechaLimite ?: return
        val hora = tarea.horaLimite ?: LocalTime.of(9, 0)
        val zona = ZoneId.systemDefault()

        // La base puede ser pospuesta; si no, se usa fechaLimite + horaLimite
        val baseMs = NotificationCache.obtenerBasePospuesta(context, tarea.id)
            ?: fecha.atTime(hora).atZone(zona).toInstant().toEpochMilli()

        val secuencia = SecuenciaAvisos.calcular(tarea.prioridad, baseMs)
        val ahora = System.currentTimeMillis()

        // Paso 0 (inicial): programar si está en el futuro con tolerancia de 60 min
        val step0 = secuencia[0]
        if (step0.triggerMs > ahora - 60 * 60_000L) {
            programarAlarmaPaso(context, tarea, baseMs, step0)
        } else {
            cancelarAlarmaTipo(context, tarea.id, 0)
        }

        // Siguiente paso tras el inicial que sea estrictamente futuro → alarma tipo 1
        val nextStep = secuencia.drop(1).firstOrNull { it.triggerMs > ahora }
        if (nextStep != null) {
            programarAlarmaPaso(context, tarea, baseMs, nextStep)
        } else {
            cancelarAlarmaTipo(context, tarea.id, 1)
        }

        // ¿Hay algún paso futuro? Si no, limpiar la caché
        val hayPasoFuturo = step0.triggerMs > ahora - 60 * 60_000L || nextStep != null
        if (hayPasoFuturo) {
            NotificationCache.guardar(
                context,
                NotifCacheEntry(
                    id = tarea.id,
                    titulo = tarea.titulo,
                    fechaLimite = fecha.toString(),
                    horaLimite = tarea.horaLimite?.toString(),
                    prioridad = tarea.prioridad.name,
                    descripcion = tarea.descripcion
                )
            )
        } else {
            NotificationCache.eliminar(context, tarea.id)
        }
    }

    // Programa una alarma para un paso concreto de la secuencia (tipo 0 o tipo 1)
    fun programarAlarmaPaso(
        context: Context,
        tarea: Tarea,
        baseMs: Long,
        paso: PasoAviso
    ) {
        val tipoAlarmaCodigo = if (paso.fase == FaseAviso.INICIAL) 0 else 1
        val requestCode = tarea.id * 10 + tipoAlarmaCodigo

        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarmManager.canScheduleExactAlarms()) {
            Log.e("LOG-NOTIFICACION", "❌ Sin permiso para alarmas exactas")
            return
        }

        val intent = Intent(context, NotificacionReceiver::class.java).apply {
            putExtra("id_tarea", tarea.id)
            putExtra("titulo", tarea.titulo)
            putExtra("fecha_limite", tarea.fechaLimite?.toString())
            putExtra("hora_limite", tarea.horaLimite?.toString())
            putExtra("descripcion", tarea.descripcion)
            putExtra("paso_indice", paso.indice)
            putExtra("prioridad_programada", tarea.prioridad.name)
            putExtra("base_ms", baseMs)
        }
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val pi = PendingIntent.getBroadcast(context, requestCode, intent, flags)

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, paso.triggerMs, pi)
            } else {
                alarmManager.setExact(AlarmManager.RTC_WAKEUP, paso.triggerMs, pi)
            }
            Log.d("LOG-NOTIFICACION", "⏰ Alarma tipo $tipoAlarmaCodigo paso ${paso.indice} (${paso.fase}) para tarea ${tarea.id} a las ${Date(paso.triggerMs)}")
        } catch (e: SecurityException) {
            Log.e("LOG-NOTIFICACION", "❌ SecurityException al programar alarma: ${e.message}")
        }
    }

    // Cancela la alarma pendiente de un tipo específico (0 o 1) sin tocar la caché
    fun cancelarAlarmaTipo(context: Context, tareaId: Int, tipo: Int) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, NotificacionReceiver::class.java)
        val flags = PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        val pi = PendingIntent.getBroadcast(context, tareaId * 10 + tipo, intent, flags)
        if (pi != null) alarmManager.cancel(pi)
    }

    fun cancelarNotificacion(context: Context, tareaId: Int) {
        cancelarAlarmaTipo(context, tareaId, 0)
        cancelarAlarmaTipo(context, tareaId, 1)

        // Retira avisos visibles (tareaId*10 = ID unificado; tareaId*10+1 por compat con versiones anteriores)
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.cancel(tareaId * 10)
        nm.cancel(tareaId * 10 + 1)

        // Cancela jobs de WorkManager
        WorkManager.getInstance(context).cancelAllWorkByTag("notif_$tareaId")

        // Elimina de caché (también borra la base pospuesta)
        NotificationCache.eliminar(context, tareaId)
    }
}

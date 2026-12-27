package com.example.mistareasapp.core.notifications.tasks

import android.app.NotificationManager
import android.content.Context
import android.util.Log
import androidx.work.*
import com.example.mistareasapp.data.tasks.Prioridad
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.util.concurrent.TimeUnit

/**
 * Worker que muestra notificaciones de tareas.
 * No está conectado al AlarmManager — se conserva como fallback para uso futuro.
 * El canal se gestiona en TareasNotificationChannel; no crear ni borrar aquí.
 */
class NotificacionWorker(context: Context, params: WorkerParameters) : Worker(context, params) {

    override fun doWork(): Result {
        val idTarea  = inputData.getInt("id_tarea", -1)
        val titulo   = inputData.getString("titulo") ?: "Tarea pendiente"
        val tipo     = inputData.getString("tipo") ?: "principal"
        val intervalo = inputData.getLong("intervalo", 0L)
        val descripcion = inputData.getString("descripcion")
        val fechaLimite = inputData.getString("fecha_limite")
            ?.let { try { LocalDate.parse(it) } catch (_: Exception) { null } }
        val horaLimite = inputData.getString("hora_limite")
            ?.let { try { LocalTime.parse(it) } catch (_: Exception) { null } }

        mostrarNotificacion(idTarea, titulo, fechaLimite, horaLimite, descripcion, tipo)

        if (tipo == "repeticion" && intervalo > 0) {
            val proximaRequest = OneTimeWorkRequestBuilder<NotificacionWorker>()
                .setInitialDelay(intervalo, TimeUnit.MILLISECONDS)
                .setInputData(inputData)
                .addTag("notif_${idTarea}_repeticion")
                .build()
            WorkManager.getInstance(applicationContext).enqueueUniqueWork(
                "notif_${idTarea}_repeticion",
                ExistingWorkPolicy.REPLACE,
                proximaRequest
            )
            Log.d("LOG-NOTIFICACION", "Repetición auto-programada para: $titulo")
        }

        return Result.success()
    }

    private fun mostrarNotificacion(
        idTarea: Int,
        titulo: String,
        fechaLimite: LocalDate?,
        horaLimite: LocalTime?,
        descripcion: String?,
        tipo: String
    ) {
        val nm = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val notifId = idTarea * 10
        val baseMs = fechaLimite?.atTime(horaLimite ?: LocalTime.of(9, 0))
            ?.atZone(ZoneId.systemDefault())?.toInstant()?.toEpochMilli() ?: System.currentTimeMillis()
        val paso = PasoAviso(0, baseMs, FaseAviso.INICIAL, 0, 0)
        val notificacion = TareasNotificationChannel.construirNotificacion(
            applicationContext, idTarea, titulo, fechaLimite, horaLimite, descripcion, paso, Prioridad.MEDIA, baseMs
        )
        nm.notify(notifId, notificacion)
    }
}

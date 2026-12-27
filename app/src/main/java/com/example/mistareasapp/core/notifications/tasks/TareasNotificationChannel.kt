package com.example.mistareasapp.core.notifications.tasks

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import com.example.mistareasapp.MainActivity
import com.example.mistareasapp.R
import com.example.mistareasapp.data.tasks.Prioridad
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.time.LocalTime
import java.time.format.DateTimeFormatter

object TareasNotificationChannel {

    const val CANAL_ID = "tareas_canal_v3"
    private const val CANAL_V2 = "tareas_canal_v2"
    private const val CANAL_V1 = "tareas_canal"

    fun inicializar(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        val audioAttr = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        val canal = NotificationChannel(CANAL_ID, "Recordatorios de tareas", NotificationManager.IMPORTANCE_HIGH).apply {
            setSound(Settings.System.DEFAULT_NOTIFICATION_URI, audioAttr)
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 800, 300, 800, 300, 800)
            enableLights(true)
            setShowBadge(true)
            lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
        }
        nm.createNotificationChannel(canal)

        // Eliminar canales anteriores
        if (nm.getNotificationChannel(CANAL_V2) != null) nm.deleteNotificationChannel(CANAL_V2)
        if (nm.getNotificationChannel(CANAL_V1) != null) nm.deleteNotificationChannel(CANAL_V1)
    }

    fun construirNotificacion(
        context: Context,
        tareaId: Int,
        titulo: String,
        fechaLimite: LocalDate?,
        horaLimite: LocalTime?,
        descripcion: String?,
        paso: PasoAviso,
        prioridad: Prioridad,
        baseMs: Long
    ): android.app.Notification {
        val notifId = tareaId * 10

        val etiquetaPaso = when (paso.fase) {
            FaseAviso.INICIAL -> ""
            FaseAviso.CORTA   -> "Recordatorio ${paso.kEnFase} de ${paso.nEnFase}"
            FaseAviso.LARGA   -> "Recordatorio ${paso.kEnFase} de ${paso.nEnFase}"
            FaseAviso.VENCIDA -> {
                val diasVencida = fechaLimite?.let {
                    ChronoUnit.DAYS.between(it, LocalDate.now()).toInt().coerceAtLeast(1)
                } ?: 1
                if (diasVencida == 1) "Vencida hace 1 día" else "Vencida hace $diasVencida días"
            }
        }
        val textoFecha = fechaLimite?.let { formatearFechaAviso(it, horaLimite) } ?: ""

        val contenidoPrincipal = when {
            etiquetaPaso.isNotEmpty() && textoFecha.isNotEmpty() -> "$etiquetaPaso · $textoFecha"
            etiquetaPaso.isNotEmpty() -> etiquetaPaso
            textoFecha.isNotEmpty() -> textoFecha
            else -> "Tarea pendiente"
        }

        val bigText = buildString {
            append(contenidoPrincipal)
            if (!descripcion.isNullOrBlank()) {
                append("\n")
                append(descripcion)
            }
        }

        // ContentIntent → abre la app y salta la fase corta si procede
        val contentIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(MainActivity.EXTRA_TAREA_NOTIF_ID, tareaId)
            putExtra("paso_indice", paso.indice)
            putExtra("paso_fase", paso.fase.name)
            putExtra("base_ms", baseMs)
            putExtra("prioridad", prioridad.name)
        }
        val contentPi = PendingIntent.getActivity(
            context, tareaId * 10 + 2, contentIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        // Acción Completar
        val completarIntent = Intent(context, AccionNotificacionReceiver::class.java).apply {
            action = AccionNotificacionReceiver.ACTION_COMPLETAR
            putExtra("id_tarea", tareaId)
            putExtra("notif_id", notifId)
            putExtra("titulo", titulo)
            putExtra("fecha_limite", fechaLimite?.toString())
            putExtra("hora_limite", horaLimite?.toString())
            putExtra("descripcion", descripcion)
            putExtra("paso_indice", paso.indice)
            putExtra("prioridad", prioridad.name)
            putExtra("base_ms", baseMs)
        }
        val completarPi = PendingIntent.getBroadcast(
            context, tareaId * 10 + 3, completarIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        // Acción Posponer (conserva fecha/hora originales para check 1.2)
        val posponerIntent = Intent(context, AccionNotificacionReceiver::class.java).apply {
            action = AccionNotificacionReceiver.ACTION_POSPONER
            putExtra("id_tarea", tareaId)
            putExtra("notif_id", notifId)
            putExtra("titulo", titulo)
            putExtra("descripcion", descripcion)
            putExtra("fecha_limite", fechaLimite?.toString())
            putExtra("hora_limite", horaLimite?.toString())
            putExtra("prioridad", prioridad.name)
        }
        val posponerPi = PendingIntent.getBroadcast(
            context, tareaId * 10 + 4, posponerIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(context, CANAL_ID)
            .setSmallIcon(R.drawable.ic_notif_tarea)
            .setContentTitle(titulo)
            .setContentText(contenidoPrincipal)
            .setStyle(NotificationCompat.BigTextStyle().bigText(bigText))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setOnlyAlertOnce(false)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(contentPi)
            .addAction(0, "✓ Completar", completarPi)
            .addAction(0, "⏱ Posponer 1h", posponerPi)
            .build()
    }

    private fun formatearFechaAviso(fechaLimite: LocalDate, horaLimite: LocalTime?): String {
        val hoy = LocalDate.now()
        val hora = horaLimite?.let { " ${it.format(DateTimeFormatter.ofPattern("HH:mm"))}" } ?: ""
        return when {
            fechaLimite == hoy -> "Hoy$hora"
            fechaLimite == hoy.minusDays(1) -> "Venció ayer$hora"
            fechaLimite.isBefore(hoy) -> "Venció el ${fechaLimite.format(DateTimeFormatter.ofPattern("dd/MM"))}$hora"
            fechaLimite == hoy.plusDays(1) -> "Mañana$hora"
            else -> "${fechaLimite.format(DateTimeFormatter.ofPattern("dd/MM/yyyy"))}$hora"
        }
    }
}

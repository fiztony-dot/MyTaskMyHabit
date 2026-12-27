package com.example.mistareasapp.core.notifications.tasks

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.widget.Toast
import androidx.work.BackoffPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.workDataOf
import com.example.mistareasapp.data.tasks.Prioridad
import com.example.mistareasapp.data.tasks.Tarea
import java.time.LocalDate
import java.time.LocalTime
import java.util.concurrent.TimeUnit

class AccionNotificacionReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val tareaId = intent.getIntExtra("id_tarea", -1)
        if (tareaId == -1) return

        when (intent.action) {
            ACTION_COMPLETAR -> handleCompletar(context, intent, tareaId)
            ACTION_POSPONER  -> handlePosponer(context, intent, tareaId)
        }
    }

    private fun handleCompletar(context: Context, intent: Intent, tareaId: Int) {
        val notifId     = intent.getIntExtra("notif_id", tareaId * 10)
        val titulo      = intent.getStringExtra("titulo") ?: "Tarea pendiente"
        val fechaStr    = intent.getStringExtra("fecha_limite")
        val horaStr     = intent.getStringExtra("hora_limite")
        val descripcion = intent.getStringExtra("descripcion")
        val pasoIndice  = intent.getIntExtra("paso_indice", 0)
        val prioridadStr = intent.getStringExtra("prioridad") ?: Prioridad.MEDIA.name
        val baseMs      = intent.getLongExtra("base_ms", 0L)

        if (!isNetworkAvailable(context)) {
            Log.w("AccionNotif", "Sin red para completar tarea $tareaId — reactivando aviso")
            Handler(Looper.getMainLooper()).post {
                Toast.makeText(context, "Sin conexión. El aviso sigue activo.", Toast.LENGTH_LONG).show()
            }
            val fechaLimite = fechaStr?.let { try { LocalDate.parse(it) } catch (_: Exception) { null } }
            val horaLimite  = horaStr?.let { try { LocalTime.parse(it) } catch (_: Exception) { null } }
            val prioridad = try { Prioridad.valueOf(prioridadStr) } catch (_: Exception) { Prioridad.MEDIA }
            val pasoBs = try { SecuenciaAvisos.calcular(prioridad, baseMs).getOrNull(pasoIndice) } catch (_: Exception) { null }
                ?: PasoAviso(0, 0L, FaseAviso.INICIAL, 0, 0)
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(notifId, TareasNotificationChannel.construirNotificacion(
                context, tareaId, titulo, fechaLimite, horaLimite, descripcion, pasoBs, prioridad, baseMs
            ))
            return
        }

        Log.d("AccionNotif", "Encolando CompletarTareaWorker para tarea $tareaId")
        val workRequest = OneTimeWorkRequestBuilder<CompletarTareaWorker>()
            .setInputData(workDataOf(
                "tarea_id"      to tareaId,
                "notif_id"      to notifId,
                "titulo"        to titulo,
                "fecha_limite"  to fechaStr,
                "hora_limite"   to horaStr,
                "descripcion"   to descripcion,
                "paso_indice"   to pasoIndice,
                "prioridad"     to prioridadStr,
                "base_ms"       to baseMs
            ))
            .setBackoffCriteria(BackoffPolicy.LINEAR, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            "completar_tarea_$tareaId",
            ExistingWorkPolicy.KEEP,
            workRequest
        )
    }

    private fun handlePosponer(context: Context, intent: Intent, tareaId: Int) {
        val notifId     = intent.getIntExtra("notif_id", tareaId * 10)
        val titulo      = intent.getStringExtra("titulo") ?: "Tarea pendiente"
        val descripcion = intent.getStringExtra("descripcion")
        val fechaLimite = intent.getStringExtra("fecha_limite")?.let {
            try { LocalDate.parse(it) } catch (_: Exception) { null }
        }
        val horaLimite = intent.getStringExtra("hora_limite")?.let {
            try { LocalTime.parse(it) } catch (_: Exception) { null }
        }
        val prioridad = try {
            Prioridad.valueOf(intent.getStringExtra("prioridad") ?: "MEDIA")
        } catch (_: Exception) { Prioridad.MEDIA }

        // Cancelar aviso visible
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.cancel(notifId)

        // Nueva base: ahora + 1 hora. Se guarda en caché para que programarNotificacion la use
        val nuevaBase = System.currentTimeMillis() + 3_600_000L
        NotificationCache.guardarBasePospuesta(context, tareaId, nuevaBase)

        // Reconstruir tarea mínima y reprogramar con la nueva base
        val tareaMinima = Tarea(
            id = tareaId,
            titulo = titulo,
            descripcion = descripcion,
            fechaLimite = fechaLimite,
            horaLimite = horaLimite,
            prioridad = prioridad
        )
        NotificationHelper.programarNotificacion(context, tareaMinima)
        Log.d("AccionNotif", "⏱ Tarea $tareaId pospuesta 1h — nueva base a las ${java.util.Date(nuevaBase)}")
    }

    private fun isNetworkAvailable(context: Context): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            cm.activeNetwork?.let { cm.getNetworkCapabilities(it) }
                ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
        } else {
            @Suppress("DEPRECATION")
            cm.activeNetworkInfo?.isConnected == true
        }
    }

    companion object {
        const val ACTION_COMPLETAR = "com.example.mistareasapp.ACTION_COMPLETAR_TAREA"
        const val ACTION_POSPONER  = "com.example.mistareasapp.ACTION_POSPONER_TAREA"
    }
}

package com.example.mistareasapp.core.notifications.tasks

import android.app.NotificationManager
import android.content.Context
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.example.mistareasapp.R
import com.example.mistareasapp.core.network.ApiClient
import com.example.mistareasapp.core.network.ApiException
import com.example.mistareasapp.core.tasks.LogicaCompletarTarea
import com.example.mistareasapp.core.tasks.TareasRefreshSignal
import com.example.mistareasapp.data.tasks.Prioridad
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException
import java.time.LocalDate
import java.time.LocalTime

class CompletarTareaWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val tareaId     = inputData.getInt("tarea_id", -1)
        val notifId     = inputData.getInt("notif_id", tareaId * 10)
        val titulo      = inputData.getString("titulo") ?: "Tarea pendiente"
        val fechaStr    = inputData.getString("fecha_limite")
        val horaStr     = inputData.getString("hora_limite")
        val descripcion = inputData.getString("descripcion")
        val pasoIndice  = inputData.getInt("paso_indice", 0)
        val prioridadStr = inputData.getString("prioridad") ?: Prioridad.MEDIA.name
        val baseMs      = inputData.getLong("base_ms", 0L)

        if (tareaId == -1) return@withContext Result.failure()

        try {
            ApiClient.initFromStorage(applicationContext)
            val completada = LogicaCompletarTarea.completarPorId(tareaId, applicationContext)
            if (completada) {
                TareasRefreshSignal.emit()
                Log.d("AccionNotif", "✅ Tarea $tareaId completada via Worker (attempt $runAttemptCount)")
            } else {
                Log.d("AccionNotif", "ℹ️ Tarea $tareaId ya completada o borrada — sin acción")
            }
            Result.success()
        } catch (e: IOException) {
            Log.w("AccionNotif", "Sin red para completar tarea $tareaId (attempt $runAttemptCount): ${e.message}")
            if (runAttemptCount < 3) Result.retry() else {
                mostrarNotifError(notifId + 5, "Sin conexión al completar \"$titulo\"")
                Result.failure()
            }
        } catch (e: ApiException) {
            Log.e("AccionNotif", "Error API completando tarea $tareaId (${e.code}): ${e.message}")
            if (e.code == 401) {
                mostrarNotifError(notifId + 5, "Sesión expirada. Abre la app e inicia sesión.")
            } else {
                // Re-mostrar el aviso original para que el usuario pueda reintentar
                val fechaLimite = fechaStr?.let { try { LocalDate.parse(it) } catch (_: Exception) { null } }
                val horaLimite  = horaStr?.let { try { LocalTime.parse(it) } catch (_: Exception) { null } }
                val prioridad = try { Prioridad.valueOf(prioridadStr) } catch (_: Exception) { Prioridad.MEDIA }
                val paso = try {
                    SecuenciaAvisos.calcular(prioridad, baseMs).getOrNull(pasoIndice)
                } catch (_: Exception) { null } ?: PasoAviso(0, 0L, FaseAviso.INICIAL, 0, 0)
                val nm = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                val notif = TareasNotificationChannel.construirNotificacion(
                    applicationContext, tareaId, titulo, fechaLimite, horaLimite, descripcion, paso, prioridad, baseMs
                )
                nm.notify(notifId, notif)
                mostrarNotifError(notifId + 5, "Error al completar \"$titulo\": ${e.message}")
            }
            Result.failure()
        } catch (e: Exception) {
            Log.e("AccionNotif", "Error inesperado completando tarea $tareaId: ${e.message}")
            if (runAttemptCount < 2) Result.retry() else Result.failure()
        }
    }

    private fun mostrarNotifError(notifId: Int, mensaje: String) {
        val nm = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val notif = NotificationCompat.Builder(applicationContext, TareasNotificationChannel.CANAL_ID)
            .setSmallIcon(R.drawable.ic_notif_tarea)
            .setContentTitle("No se pudo completar la tarea")
            .setContentText(mensaje)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .build()
        nm.notify(notifId, notif)
    }
}

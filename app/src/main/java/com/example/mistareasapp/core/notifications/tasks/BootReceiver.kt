package com.example.mistareasapp.core.notifications.tasks

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import com.example.mistareasapp.core.network.ApiClient
import com.example.mistareasapp.core.network.TareasApiRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.util.concurrent.TimeUnit

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val accion = intent.action ?: return
        if (accion !in ACCIONES_SOPORTADAS) return

        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                ApiClient.initFromStorage(context)
                val tareas = TareasApiRepository.obtenerPendientes()
                val ahora = System.currentTimeMillis()
                var programadas = 0
                tareas.forEach { tarea ->
                    if (tarea.fechaLimite == null || tarea.estaCompletada) return@forEach
                    // programarNotificacion maneja si el inicial ya pasó y busca el siguiente paso futuro
                    val baseMs = NotificationCache.obtenerBasePospuesta(context, tarea.id)
                        ?: tarea.fechaLimite.atTime(tarea.horaLimite ?: java.time.LocalTime.of(9, 0))
                            .atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
                    val secuencia = SecuenciaAvisos.calcular(tarea.prioridad, baseMs)
                    val hayPasoFuturo = SecuenciaAvisos.siguientePasoFuturo(secuencia, ahora) != null
                    if (hayPasoFuturo) {
                        NotificationHelper.programarNotificacion(context, tarea)
                        programadas++
                    }
                }
                Log.d("BOOT_RECEIVER", "✅ Reprogramadas $programadas alarmas tras: $accion")
            } catch (e: Exception) {
                Log.e("BOOT_RECEIVER", "Sin red al reprogramar: ${e.message}. Usando caché local + WorkManager")

                // 1) Reprogramar desde caché local sin red
                val ahora = System.currentTimeMillis()
                NotificationCache.obtenerTodos(context).forEach { entry ->
                    val tarea = entry.toTarea()
                    if (tarea.fechaLimite == null) return@forEach
                    val baseMs = NotificationCache.obtenerBasePospuesta(context, tarea.id)
                        ?: tarea.fechaLimite.atTime(tarea.horaLimite ?: java.time.LocalTime.of(9, 0))
                            .atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
                    val secuencia = SecuenciaAvisos.calcular(tarea.prioridad, baseMs)
                    if (SecuenciaAvisos.siguientePasoFuturo(secuencia, ahora) != null) {
                        NotificationHelper.programarNotificacion(context, tarea)
                    }
                }

                // 2) Encolar WorkManager para sincronizar cuando haya red
                val constraints = Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build()
                val workRequest = OneTimeWorkRequestBuilder<ReprogramarAlarmWorker>()
                    .setConstraints(constraints)
                    .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.MINUTES)
                    .build()
                WorkManager.getInstance(context).enqueueUniqueWork(
                    "reprogramar_boot",
                    ExistingWorkPolicy.REPLACE,
                    workRequest
                )
            } finally {
                SincronizarAlarmasWorker.registrar(context)
                ConciliacionAlarmReceiver.registrar(context)
                pendingResult.finish()
            }
        }
    }

    companion object {
        private val ACCIONES_SOPORTADAS = setOf(
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED
        )
    }
}

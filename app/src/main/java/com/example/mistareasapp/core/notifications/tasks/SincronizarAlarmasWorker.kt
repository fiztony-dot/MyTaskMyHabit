package com.example.mistareasapp.core.notifications.tasks

import android.content.Context
import android.util.Log
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit

class SincronizarAlarmasWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        try {
            Log.d("SINCRONIZAR_WORKER", "⏰ Iniciando sincronización periódica de alarmas")
            ConciliadorAlarmas.conciliar(applicationContext)
            Log.d("SINCRONIZAR_WORKER", "✅ Sincronización completada")
            Result.success()
        } catch (e: Exception) {
            Log.e("SINCRONIZAR_WORKER", "Error en sincronización: ${e.message}")
            Result.retry()
        }
    }

    companion object {
        private const val WORK_NAME = "sincronizar_alarmas_periodico"

        fun registrar(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val request = PeriodicWorkRequestBuilder<SincronizarAlarmasWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 1, TimeUnit.MINUTES)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
            Log.d("SINCRONIZAR_WORKER", "✅ PeriodicWork registrado ($WORK_NAME)")
        }
    }
}

package com.example.mistareasapp.core.notifications.tasks

import android.content.Context
import android.util.Log
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class ReprogramarAlarmWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        try {
            ConciliadorAlarmas.conciliar(applicationContext)
            Log.d("REPROGRAMAR_WORKER", "✅ Alarmas sincronizadas via WorkManager")
            Result.success()
        } catch (e: Exception) {
            Log.e("REPROGRAMAR_WORKER", "Error: ${e.message}")
            Result.retry()
        }
    }
}

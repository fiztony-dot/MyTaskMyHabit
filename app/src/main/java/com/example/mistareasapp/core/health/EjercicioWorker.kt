package com.example.mistareasapp.core.health

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.example.mistareasapp.data.health.saludSana
import com.example.mistareasapp.data.health.SaludDatabase
import com.example.mistareasapp.data.health.sincro.SincroEjercicio
import java.util.concurrent.TimeUnit

fun segundoPlanoDisponible(context: Context): Boolean =
    estadoHealthConnect(context) == EstadoHealthConnect.DISPONIBLE &&
        HealthConnectClient.getOrCreate(context).features
            .getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND) ==
        HealthConnectFeatures.FEATURE_STATUS_AVAILABLE

/** Lee lo nuevo con la app cerrada. Sin permiso, función o primera importación, no hace nada. */
class EjercicioWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result {
        val ctx = applicationContext
        // Un fallo se reintenta en la siguiente vuelta: nunca se marca la tarea como fallida
        runCatching {
            val almacen = AlmacenEjercicio.de(ctx)
            val estado = almacen.leer()
            if (estado.importados.isEmpty() || estado.avance != null) return Result.success()
            if (!saludSana(ctx) || !segundoPlanoDisponible(ctx)) {
                return Result.success()
            }
            val fuente = fuenteSalud(ctx) ?: return Result.success()
            if (!fuente.permisos().segundoPlano) return Result.success()
            ImportadorEjercicio(fuente, SaludDatabase.obtener(ctx), almacen).leer()
            SincroEjercicio.trasCambios(ctx)
        }
        return Result.success()
    }

    companion object {
        fun registrar(context: Context) {
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                "ejercicio_lectura",
                ExistingPeriodicWorkPolicy.KEEP,
                PeriodicWorkRequestBuilder<EjercicioWorker>(4, TimeUnit.HOURS).build()
            )
        }
    }
}

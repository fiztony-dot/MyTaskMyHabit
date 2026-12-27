package com.example.mistareasapp.core.health

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord

/** Permisos de lectura que usa la app. Tienen que estar también en el manifiesto. */
object PermisosSalud {
    val DATOS: Map<String, String> = linkedMapOf(
        HealthPermission.getReadPermission(ExerciseSessionRecord::class) to "Entrenamientos",
        HealthPermission.getReadPermission(StepsRecord::class) to "Pasos",
        HealthPermission.getReadPermission(DistanceRecord::class) to "Distancia",
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class) to "Calorías activas",
        HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class) to "Calorías totales",
        HealthPermission.getReadPermission(HeartRateRecord::class) to "Frecuencia cardíaca",
        HealthPermission.getReadPermission(RestingHeartRateRecord::class) to "Frecuencia en reposo"
    )
    const val HISTORIAL = HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY
    const val SEGUNDO_PLANO = HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND
}

enum class EstadoHealthConnect { DISPONIBLE, NO_DISPONIBLE, HAY_QUE_ACTUALIZAR }

fun estadoHealthConnect(context: Context): EstadoHealthConnect =
    when (HealthConnectClient.getSdkStatus(context)) {
        HealthConnectClient.SDK_AVAILABLE -> EstadoHealthConnect.DISPONIBLE
        HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> EstadoHealthConnect.HAY_QUE_ACTUALIZAR
        else -> EstadoHealthConnect.NO_DISPONIBLE
    }

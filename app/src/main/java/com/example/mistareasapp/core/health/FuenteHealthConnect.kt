package com.example.mistareasapp.core.health

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.aggregate.AggregateMetric
import androidx.health.connect.client.aggregate.AggregationResult
import androidx.health.connect.client.changes.DeletionChange
import androidx.health.connect.client.changes.UpsertionChange
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ChangesTokenRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.Period
import kotlin.reflect.KClass

private val REGISTRO: Map<Dato, KClass<out Record>> = mapOf(
    Dato.SESIONES to ExerciseSessionRecord::class,
    Dato.PASOS to StepsRecord::class,
    Dato.DISTANCIA to DistanceRecord::class,
    Dato.KCAL_ACTIVAS to ActiveCaloriesBurnedRecord::class,
    Dato.KCAL_TOTALES to TotalCaloriesBurnedRecord::class,
    Dato.PULSO to HeartRateRecord::class,
    Dato.REPOSO to RestingHeartRateRecord::class
)

/** La fuente real, o null si Health Connect no está disponible. */
fun fuenteHealthConnect(context: Context): FuenteSalud? =
    if (estadoHealthConnect(context) != EstadoHealthConnect.DISPONIBLE) null
    else FuenteHealthConnect(HealthConnectClient.getOrCreate(context))

class FuenteHealthConnect(private val client: HealthConnectClient) : FuenteSalud {

    override suspend fun permisos(): Permisos {
        val dados = client.permissionController.getGrantedPermissions()
        return Permisos(
            datos = REGISTRO.filterValues { HealthPermission.getReadPermission(it) in dados }.keys,
            historial = PermisosSalud.HISTORIAL in dados,
            segundoPlano = PermisosSalud.SEGUNDO_PLANO in dados
        )
    }

    override suspend fun masAntiguo(datos: Set<Dato>): Instant? {
        suspend fun <T : Record> primero(tipo: KClass<T>): T? = client.readRecords(
            ReadRecordsRequest(tipo, TimeRangeFilter.before(Instant.now()), ascendingOrder = true, pageSize = 1)
        ).records.firstOrNull()

        return listOfNotNull(
            if (Dato.SESIONES in datos) primero(ExerciseSessionRecord::class)?.startTime else null,
            if (Dato.PASOS in datos) primero(StepsRecord::class)?.startTime else null,
            if (Dato.DISTANCIA in datos) primero(DistanceRecord::class)?.startTime else null,
            if (Dato.PULSO in datos) primero(HeartRateRecord::class)?.startTime else null,
            if (Dato.REPOSO in datos) primero(RestingHeartRateRecord::class)?.time else null
        ).minOrNull()
    }

    override suspend fun sesiones(desde: Instant, hasta: Instant, pagina: String?): PaginaSesiones {
        val respuesta = client.readRecords(
            ReadRecordsRequest(
                ExerciseSessionRecord::class,
                TimeRangeFilter.between(desde, hasta),
                dataOriginFilter = setOf(DataOrigin(ORIGEN_ZEPP)),
                pageToken = pagina
            )
        )
        return PaginaSesiones(respuesta.records.map { it.aSesion() }, respuesta.pageToken?.takeIf { it.isNotEmpty() })
    }

    override suspend fun metricas(origen: String, inicio: Instant, fin: Instant, datos: Set<Dato>): MetricasSesion {
        val pedidas = buildSet<AggregateMetric<*>> {
            if (Dato.DISTANCIA in datos) add(DistanceRecord.DISTANCE_TOTAL)
            if (Dato.KCAL_ACTIVAS in datos) add(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL)
            if (Dato.KCAL_TOTALES in datos) add(TotalCaloriesBurnedRecord.ENERGY_TOTAL)
            if (Dato.PULSO in datos) {
                add(HeartRateRecord.BPM_AVG)
                add(HeartRateRecord.BPM_MAX)
            }
        }
        if (pedidas.isEmpty()) return MetricasSesion()
        val r: AggregationResult = client.aggregate(
            AggregateRequest(pedidas, TimeRangeFilter.between(inicio, fin), setOf(DataOrigin(origen)))
        )
        return MetricasSesion(
            distanciaM = r[DistanceRecord.DISTANCE_TOTAL]?.inMeters,
            kcalActivas = r[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories,
            kcalTotales = r[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.inKilocalories,
            fcMedia = r[HeartRateRecord.BPM_AVG],
            fcMaxima = r[HeartRateRecord.BPM_MAX]
        )
    }

    // Siempre el agregado y sin filtrar por origen: Health Connect quita los solapes según la
    // prioridad de apps. Sumar registros sueltos contaría dos veces móvil y reloj
    private suspend fun <T : Any> porDia(
        metrica: AggregateMetric<T>,
        desde: LocalDate,
        hasta: LocalDate
    ): Map<LocalDate, T> {
        val fin = minOf(hasta.plusDays(1).atStartOfDay(), LocalDateTime.now())
        if (!desde.atStartOfDay().isBefore(fin)) return emptyMap()
        return client.aggregateGroupByPeriod(
            AggregateGroupByPeriodRequest(
                metrics = setOf(metrica),
                timeRangeFilter = TimeRangeFilter.between(desde.atStartOfDay(), fin),
                timeRangeSlicer = Period.ofDays(1)
            )
        ).mapNotNull { grupo -> grupo.result[metrica]?.let { grupo.startTime.toLocalDate() to it } }.toMap()
    }

    override suspend fun pasosPorDia(desde: LocalDate, hasta: LocalDate) =
        porDia(StepsRecord.COUNT_TOTAL, desde, hasta)

    override suspend fun distanciaPorDia(desde: LocalDate, hasta: LocalDate) =
        porDia(DistanceRecord.DISTANCE_TOTAL, desde, hasta).mapValues { it.value.inMeters }

    override suspend fun reposoPorDia(desde: LocalDate, hasta: LocalDate) =
        porDia(RestingHeartRateRecord.BPM_AVG, desde, hasta)

    override suspend fun nuevoToken(): String = client.getChangesToken(
        ChangesTokenRequest(
            recordTypes = setOf(ExerciseSessionRecord::class),
            dataOriginFilters = setOf(DataOrigin(ORIGEN_ZEPP))
        )
    )

    override suspend fun cambios(token: String): PaginaCambios {
        val respuesta = client.getChanges(token)
        return PaginaCambios(
            altas = respuesta.changes.filterIsInstance<UpsertionChange>()
                .mapNotNull { (it.record as? ExerciseSessionRecord)?.aSesion() },
            borrados = respuesta.changes.filterIsInstance<DeletionChange>().map { it.recordId },
            siguiente = respuesta.nextChangesToken,
            hayMas = respuesta.hasMore,
            caducado = respuesta.changesTokenExpired
        )
    }

    private fun ExerciseSessionRecord.aSesion() = SesionHc(
        id = metadata.id,
        origen = metadata.dataOrigin.packageName,
        inicio = startTime,
        fin = endTime,
        desfaseSeg = startZoneOffset?.totalSeconds,
        tipo = exerciseType,
        titulo = title,
        tramos = segments.map { TramoHc(it.startTime, it.endTime, it.segmentType, it.repetitions) },
        modificado = metadata.lastModifiedTime
    )
}

package com.example.mistareasapp.core.health

import android.util.Log
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSegment
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.Period
import java.time.ZoneId
import java.time.ZoneOffset
import kotlin.reflect.KClass
import kotlinx.coroutines.CancellationException

/*
 * Prueba de acceso (E1a). Todo lo que se lee se queda en memoria para pintarlo: no se guarda
 * nada y en el log solo salen recuentos y tipos de error.
 */

private const val TAG = "SALUD_PRUEBA"

/** Un apartado de la pantalla: cada uno falla por separado. */
sealed interface Lectura<out T> {
    data class Datos<T>(val valor: T) : Lectura<T>
    data object SinPermiso : Lectura<Nothing>
    data class Fallo(val tipo: String) : Lectura<Nothing>
}

data class SesionPrueba(
    val inicio: LocalDateTime,
    val tipo: Int,
    val titulo: String?,
    val minutos: Long,
    val tramos: Int,
    val pausas: Int,
    val origen: String,
    /** null: no se ha podido comprobar (sin permiso o con error). */
    val hayDistancia: Boolean?,
    val hayPulso: Boolean?
)

data class DiaPasos(val dia: LocalDate, val pasos: Long?, val origenes: Set<String>)

data class Recuento(val registros: Int, val muestras: Int?, val origenes: Set<String>)

data class MasAntiguo(val dato: String, val fecha: LocalDate, val origen: String)

data class ResultadoPrueba(
    val sesiones: Lectura<List<SesionPrueba>>,
    val pasos: Lectura<List<DiaPasos>>,
    val distancia: Lectura<Recuento>,
    val pulso: Lectura<Recuento>,
    val reposo: Lectura<Recuento>,
    val masAntiguos: List<MasAntiguo>
)

fun nombreTipoEjercicio(tipo: Int): String = when (tipo) {
    ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL -> "Natación en piscina"
    ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "Natación en aguas abiertas"
    ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING -> "Fuerza"
    ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING -> "Halterofilia"
    ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "Caminata"
    ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "Senderismo"
    ExerciseSessionRecord.EXERCISE_TYPE_RUNNING -> "Running"
    ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "Running en cinta"
    ExerciseSessionRecord.EXERCISE_TYPE_TENNIS -> "Tenis"
    ExerciseSessionRecord.EXERCISE_TYPE_BIKING -> "Ciclismo"
    ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "Bicicleta estática"
    ExerciseSessionRecord.EXERCISE_TYPE_OTHER_WORKOUT -> "Otro"
    else -> "Sin nombre"
}

private suspend fun <T> intentar(permitido: Boolean, leer: suspend () -> T): Lectura<T> {
    if (!permitido) return Lectura.SinPermiso
    return try {
        Lectura.Datos(leer())
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Log.w(TAG, "Lectura fallida: ${e.javaClass.simpleName}")
        Lectura.Fallo(e.javaClass.simpleName)
    }
}

private suspend fun <T : Record> HealthConnectClient.leerTodos(tipo: KClass<T>, rango: TimeRangeFilter): List<T> {
    val todos = mutableListOf<T>()
    var pagina: String? = null
    do {
        val respuesta = readRecords(ReadRecordsRequest(tipo, rango, pageToken = pagina))
        todos += respuesta.records
        pagina = respuesta.pageToken
    } while (!pagina.isNullOrEmpty())
    return todos
}

suspend fun leerPrueba(client: HealthConnectClient, concedidos: Set<String>): ResultadoPrueba {
    fun puede(tipo: KClass<out Record>) = HealthPermission.getReadPermission(tipo) in concedidos

    val ahora = Instant.now()
    val zona = ZoneId.systemDefault()
    val hoy = LocalDate.now(zona)
    val treintaDias = TimeRangeFilter.between(ahora.minus(Duration.ofDays(30)), ahora)
    // Hoy y los seis días anteriores, por días naturales
    val desdeSiete = hoy.minusDays(6).atStartOfDay()
    val sieteDias = TimeRangeFilter.between(desdeSiete.atZone(zona).toInstant(), ahora)

    val sesiones = intentar(puede(ExerciseSessionRecord::class)) {
        client.leerTodos(ExerciseSessionRecord::class, treintaDias)
            .sortedByDescending { it.startTime }
            .map { sesion ->
                val intervalo = TimeRangeFilter.between(sesion.startTime, sesion.endTime)
                val origen = setOf(sesion.metadata.dataOrigin)
                val distancia = intentar(puede(DistanceRecord::class)) {
                    client.aggregate(AggregateRequest(setOf(DistanceRecord.DISTANCE_TOTAL), intervalo, origen))[
                        DistanceRecord.DISTANCE_TOTAL] != null
                }
                val pulso = intentar(puede(HeartRateRecord::class)) {
                    client.aggregate(AggregateRequest(setOf(HeartRateRecord.BPM_AVG), intervalo, origen))[
                        HeartRateRecord.BPM_AVG] != null
                }
                val desfase = sesion.startZoneOffset ?: ZoneOffset.systemDefault().rules.getOffset(sesion.startTime)
                SesionPrueba(
                    inicio = LocalDateTime.ofInstant(sesion.startTime, desfase),
                    tipo = sesion.exerciseType,
                    titulo = sesion.title,
                    minutos = Duration.between(sesion.startTime, sesion.endTime).toMinutes(),
                    tramos = sesion.segments.size,
                    pausas = sesion.segments.count {
                        it.segmentType == ExerciseSegment.EXERCISE_SEGMENT_TYPE_PAUSE ||
                            it.segmentType == ExerciseSegment.EXERCISE_SEGMENT_TYPE_REST
                    },
                    origen = sesion.metadata.dataOrigin.packageName,
                    hayDistancia = (distancia as? Lectura.Datos)?.valor,
                    hayPulso = (pulso as? Lectura.Datos)?.valor
                )
            }
    }

    // Siempre con el agregado: sumar registros sueltos contaría dos veces móvil y reloj
    val pasos = intentar(puede(StepsRecord::class)) {
        val grupos = client.aggregateGroupByPeriod(
            AggregateGroupByPeriodRequest(
                metrics = setOf(StepsRecord.COUNT_TOTAL),
                timeRangeFilter = TimeRangeFilter.between(desdeSiete, LocalDateTime.now(zona)),
                timeRangeSlicer = Period.ofDays(1)
            )
        ).associateBy { it.startTime.toLocalDate() }
        (6L downTo 0L).map { atras ->
            val dia = hoy.minusDays(atras)
            val grupo = grupos[dia]
            DiaPasos(
                dia,
                grupo?.result?.get(StepsRecord.COUNT_TOTAL),
                grupo?.result?.dataOrigins?.map { it.packageName }?.toSet().orEmpty()
            )
        }
    }

    val distancia = intentar(puede(DistanceRecord::class)) {
        val leidos = client.leerTodos(DistanceRecord::class, sieteDias)
        Recuento(leidos.size, null, leidos.map { it.metadata.dataOrigin.packageName }.toSet())
    }
    val pulso = intentar(puede(HeartRateRecord::class)) {
        val leidos = client.leerTodos(HeartRateRecord::class, sieteDias)
        Recuento(leidos.size, leidos.sumOf { it.samples.size }, leidos.map { it.metadata.dataOrigin.packageName }.toSet())
    }
    val reposo = intentar(puede(RestingHeartRateRecord::class)) {
        val leidos = client.leerTodos(RestingHeartRateRecord::class, sieteDias)
        Recuento(leidos.size, null, leidos.map { it.metadata.dataOrigin.packageName }.toSet())
    }

    // Health Connect no dice desde cuándo se puede leer: se pide el registro más antiguo que entregue
    suspend fun <T : Record> masAntiguo(
        nombre: String,
        tipo: KClass<T>,
        fechaDe: (T) -> Instant
    ): MasAntiguo? {
        suspend fun primero(rango: TimeRangeFilter) =
            client.readRecords(ReadRecordsRequest(tipo, rango, ascendingOrder = true, pageSize = 1))
                .records.firstOrNull()

        val lectura = intentar(puede(tipo)) {
            val registro = if (PermisosSalud.HISTORIAL in concedidos) primero(TimeRangeFilter.before(ahora))
            else primero(ultimosTreintaDias(ahora))
            registro?.let {
                MasAntiguo(nombre, fechaDe(it).atZone(zona).toLocalDate(), it.metadata.dataOrigin.packageName)
            }
        }
        return (lectura as? Lectura.Datos)?.valor
    }

    val masAntiguos = listOfNotNull(
        masAntiguo("Entrenamientos", ExerciseSessionRecord::class) { it.startTime },
        masAntiguo("Pasos", StepsRecord::class) { it.startTime },
        masAntiguo("Distancia", DistanceRecord::class) { it.startTime },
        masAntiguo("Frecuencia cardíaca", HeartRateRecord::class) { it.startTime }
    )

    Log.i(
        TAG,
        "Prueba: sesiones=${(sesiones as? Lectura.Datos)?.valor?.size} " +
            "distancia=${(distancia as? Lectura.Datos)?.valor?.registros} " +
            "pulso=${(pulso as? Lectura.Datos)?.valor?.registros} " +
            "reposo=${(reposo as? Lectura.Datos)?.valor?.registros}"
    )
    return ResultadoPrueba(sesiones, pasos, distancia, pulso, reposo, masAntiguos)
}

/**
 * Sin permiso de historial se mira solo en los últimos 30 días: lo anterior a ese plazo que
 * fuera legible por la fecha de la primera concesión no se puede saber sin probar.
 */
private fun ultimosTreintaDias(ahora: Instant) =
    TimeRangeFilter.between(ahora.minus(Duration.ofDays(30)), ahora)

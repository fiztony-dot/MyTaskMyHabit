package com.example.mistareasapp.core.health

import android.util.Log
import androidx.health.connect.client.records.ExerciseSegment
import androidx.room.withTransaction
import com.example.mistareasapp.data.health.PasosDiaEntidad
import com.example.mistareasapp.data.health.ReposoEntidad
import com.example.mistareasapp.data.health.SaludDatabase
import com.example.mistareasapp.data.health.SegmentoEntidad
import com.example.mistareasapp.data.health.SesionEntidad
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

private const val TAG = "EJERCICIO"
private val BLOQUE: Duration = Duration.ofDays(30)
private val RECIENTE: Duration = Duration.ofDays(7)
private const val MAXIMO_AUSENTES = 5

private val PAUSAS = setOf(
    ExerciseSegment.EXERCISE_SEGMENT_TYPE_PAUSE,
    ExerciseSegment.EXERCISE_SEGMENT_TYPE_REST
)

/** Duración menos pausas y descansos; los tramos que se solapan no se descuentan dos veces. */
fun segundosActivos(inicio: Instant, fin: Instant, tramos: List<TramoHc>): Long {
    var parado = 0L
    var hasta = inicio
    tramos.filter { it.tipo in PAUSAS }.sortedBy { it.inicio }.forEach {
        val desde = maxOf(it.inicio, hasta)
        val final = minOf(it.fin, fin)
        if (final > desde) {
            parado += Duration.between(desde, final).seconds
            hasta = final
        }
    }
    return Duration.between(inicio, fin).seconds - parado
}

private class Preparada(val sesion: SesionEntidad, val segmentos: List<SegmentoEntidad>)

/**
 * Lleva lo que entrega Health Connect a `salud_db`. La ausencia nunca borra: una sesión solo se
 * marca como eliminada ante un aviso de borrado (o, con el token caducado, tras releer entero el
 * periodo). Un valor que ahora no llega no pisa el que ya estaba guardado.
 */
class ImportadorEjercicio(
    private val fuente: FuenteSalud,
    private val db: SaludDatabase,
    private val almacen: AlmacenEjercicio,
    private val ahora: () -> Instant = Instant::now,
    private val zona: ZoneId = ZoneId.systemDefault()
) {
    private val dao get() = db.dao()

    /** true si se ha leído. Si no, el motivo queda en el estado. */
    suspend fun leer(): Boolean = cerrojo.withLock {
        try {
            val permisos = fuente.permisos()
            if (permisos.datos.isEmpty()) {
                almacen.actualizar { it.copy(error = "Falta permiso.") }
                return false
            }
            val instante = ahora()
            if (Dato.SESIONES in permisos.datos) {
                // El token se pide antes de importar para no perder lo que entre mientras tanto
                if (almacen.leer().token == null) {
                    val token = fuente.nuevoToken()
                    almacen.actualizar { it.copy(token = token) }
                } else {
                    aplicarCambios(permisos, instante)
                }
            }
            val estado = almacen.leer()
            if (estado.avance != null || !estado.importados.containsAll(permisos.datos) ||
                (permisos.historial && !estado.conHistorial)
            ) {
                importar(permisos, instante)
            }
            recalcularRecientes(permisos, instante)
            almacen.actualizar { it.copy(ultimaLecturaMs = instante.toEpochMilli(), error = null) }
            Log.i(TAG, "Lectura hecha: sesiones=${dao.contarSesiones()}")
            true
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Lectura fallida: ${e.javaClass.simpleName}")
            almacen.actualizar { it.copy(error = "No se ha podido leer (${e.javaClass.simpleName}).") }
            false
        }
    }

    private fun dia(instante: Instant): LocalDate = instante.atZone(zona).toLocalDate()

    /** Sin historial no se puede pedir nada de hace más de 30 días. */
    private fun primerDiaLegible(permisos: Permisos, instante: Instant, desde: LocalDate): LocalDate =
        if (permisos.historial) desde else maxOf(desde, dia(instante).minusDays(29))

    private suspend fun importar(permisos: Permisos, instante: Instant) {
        val avanceGuardado = almacen.leer().avance
            ?.takeIf { it.datos == permisos.datos && it.conHistorial == permisos.historial }
        var avance = avanceGuardado ?: run {
            val limite =
                if (permisos.historial) fuente.masAntiguo(permisos.datos) ?: instante.minus(BLOQUE)
                else instante.minus(BLOQUE)
            Avance(
                instante.toEpochMilli(), instante.toEpochMilli(), limite.toEpochMilli(),
                permisos.datos, permisos.historial
            )
        }
        almacen.actualizar { it.copy(avance = avance) }

        val limite = Instant.ofEpochMilli(avance.limiteMs)
        while (avance.hastaMs > avance.limiteMs) {
            val hasta = Instant.ofEpochMilli(avance.hastaMs)
            val desde = maxOf(hasta.minus(BLOQUE), limite)
            if (Dato.SESIONES in permisos.datos) {
                leerSesiones(desde, hasta) { pagina -> guardar(pagina.map { preparar(it, permisos, instante) }) }
            }
            leerDias(permisos, primerDiaLegible(permisos, instante, dia(desde)), dia(hasta), instante)
            avance = avance.copy(hastaMs = desde.toEpochMilli())
            almacen.actualizar { it.copy(avance = avance) }
        }
        almacen.actualizar {
            it.copy(
                avance = null,
                importados = it.importados + permisos.datos,
                conHistorial = it.conHistorial || permisos.historial,
                // Si la importación se reanudó tarde, la relectura cubre desde que empezó
                ultimaLecturaMs = it.ultimaLecturaMs ?: avance.inicioMs
            )
        }
    }

    private suspend fun leerSesiones(desde: Instant, hasta: Instant, usar: suspend (List<SesionHc>) -> Unit) {
        var pagina: String? = null
        do {
            val respuesta = fuente.sesiones(desde, hasta, pagina)
            usar(respuesta.sesiones.filter { it.origen == ORIGEN_ZEPP })
            pagina = respuesta.siguiente
        } while (pagina != null)
    }

    private suspend fun preparar(s: SesionHc, permisos: Permisos, instante: Instant): Preparada {
        val inicioMs = s.inicio.toEpochMilli()
        val anterior = dao.sesion(s.origen, inicioMs)
        val m = fuente.metricas(s.origen, s.inicio, s.fin, permisos.datos)
        val desfase = s.desfaseSeg ?: zona.rules.getOffset(s.inicio).totalSeconds
        val sesion = SesionEntidad(
            origen = s.origen,
            inicioMs = inicioMs,
            hcId = s.id,
            finMs = s.fin.toEpochMilli(),
            desfaseSeg = desfase,
            fecha = s.inicio.plusSeconds(desfase.toLong()).atZone(java.time.ZoneOffset.UTC).toLocalDate().toString(),
            tipo = s.tipo,
            titulo = s.titulo,
            duracionSeg = Duration.between(s.inicio, s.fin).seconds,
            activoSeg = segundosActivos(s.inicio, s.fin, s.tramos),
            distanciaM = m.distanciaM ?: anterior?.distanciaM,
            kcalActivas = m.kcalActivas ?: anterior?.kcalActivas,
            kcalTotales = m.kcalTotales ?: anterior?.kcalTotales,
            fcMedia = m.fcMedia ?: anterior?.fcMedia,
            fcMaxima = m.fcMaxima ?: anterior?.fcMaxima,
            modificadoMs = s.modificado.toEpochMilli(),
            eliminadoMs = null
        )
        val segmentos = s.tramos.sortedBy { it.inicio }.mapIndexed { i, t ->
            SegmentoEntidad(s.origen, inicioMs, i, t.inicio.toEpochMilli(), t.fin.toEpochMilli(), t.tipo, t.repeticiones)
        }
        return Preparada(sesion, segmentos)
    }

    private suspend fun guardar(preparadas: List<Preparada>) = preparadas.forEach {
        val s = it.sesion
        if (dao.sesion(s.origen, s.inicioMs) != s || dao.segmentos(s.origen, s.inicioMs) != it.segmentos) {
            dao.guardarSesion(s, it.segmentos)
        }
    }

    private suspend fun aplicarCambios(permisos: Permisos, instante: Instant) {
        do {
            val token = checkNotNull(almacen.leer().token)
            val pagina = fuente.cambios(token)
            if (pagina.caducado) return recuperar(permisos, instante)
            val altas = pagina.altas.filter { it.origen == ORIGEN_ZEPP }.map { preparar(it, permisos, instante) }
            db.withTransaction {
                guardar(altas)
                // Los borrados van después. Si la fila ya tiene otro id, este aviso no la encuentra
                pagina.borrados.flatMap { dao.sesionesConHcId(it) }.forEach {
                    dao.marcarEliminada(it.origen, it.inicioMs, instante.toEpochMilli())
                }
            }
            almacen.actualizar { it.copy(token = pagina.siguiente) }
        } while (pagina.hayMas)
    }

    /** Token caducado: token nuevo antes de releer, y solo se borra lo ausente si son pocos. */
    private suspend fun recuperar(permisos: Permisos, instante: Instant) {
        val token = fuente.nuevoToken()
        var desde = Instant.ofEpochMilli(almacen.leer().ultimaLecturaMs ?: instante.toEpochMilli()).minus(RECIENTE)
        if (!permisos.historial) desde = maxOf(desde, instante.minus(Duration.ofDays(29)))
        val leidas = mutableSetOf<Long>()
        leerSesiones(desde, instante) { pagina ->
            guardar(pagina.map { preparar(it, permisos, instante) })
            pagina.forEach { leidas += it.inicio.toEpochMilli() }
        }
        // Aquí solo se llega si la relectura terminó entera
        val guardadas = dao.vivasEntre(desde.toEpochMilli(), instante.toEpochMilli())
        val ausentes = guardadas.filter { it.inicioMs !in leidas }
        val demasiadas = ausentes.size > MAXIMO_AUSENTES || ausentes.size * 2 > guardadas.size
        if (!demasiadas) {
            ausentes.forEach { dao.marcarEliminada(it.origen, it.inicioMs, instante.toEpochMilli()) }
        }
        almacen.actualizar {
            it.copy(
                token = token,
                aviso = if (demasiadas && ausentes.isNotEmpty()) {
                    "Health Connect ya no entrega ${ausentes.size} entrenamientos guardados. No se han borrado."
                } else it.aviso
            )
        }
    }

    /** Las métricas, los pasos y el reposo pueden llegar tarde: se releen los últimos días. */
    private suspend fun recalcularRecientes(permisos: Permisos, instante: Instant) {
        dao.vivasEntre(instante.minus(RECIENTE).toEpochMilli(), instante.toEpochMilli()).forEach { s ->
            val m = fuente.metricas(
                s.origen, Instant.ofEpochMilli(s.inicioMs), Instant.ofEpochMilli(s.finMs), permisos.datos
            )
            val nueva = s.copy(
                distanciaM = m.distanciaM ?: s.distanciaM,
                kcalActivas = m.kcalActivas ?: s.kcalActivas,
                kcalTotales = m.kcalTotales ?: s.kcalTotales,
                fcMedia = m.fcMedia ?: s.fcMedia,
                fcMaxima = m.fcMaxima ?: s.fcMaxima
            )
            if (nueva != s) dao.actualizar(nueva)
        }
        var desde = dia(instante).minusDays(6)
        almacen.leer().ultimaLecturaMs?.let { desde = minOf(desde, dia(Instant.ofEpochMilli(it))) }
        leerDias(permisos, primerDiaLegible(permisos, instante, desde), dia(instante), instante)
    }

    private suspend fun leerDias(permisos: Permisos, desde: LocalDate, hasta: LocalDate, instante: Instant) {
        if (desde > hasta) return
        val pasos = if (Dato.PASOS in permisos.datos) fuente.pasosPorDia(desde, hasta) else emptyMap()
        val distancia = if (Dato.DISTANCIA in permisos.datos) fuente.distanciaPorDia(desde, hasta) else emptyMap()
        val reposo = if (Dato.REPOSO in permisos.datos) fuente.reposoPorDia(desde, hasta) else emptyMap()
        val objetivo = almacen.leer().objetivo
        db.withTransaction {
            (pasos.keys + distancia.keys).forEach { d ->
                val anterior = dao.pasosDe(d.toString())
                val nuevo = PasosDiaEntidad(
                    d.toString(),
                    pasos[d] ?: anterior?.pasos,
                    distancia[d] ?: anterior?.distanciaM,
                    anterior?.objetivo ?: objetivo,
                    anterior?.actualizadoMs ?: instante.toEpochMilli()
                )
                if (anterior == null) dao.insertar(nuevo)
                else if (nuevo != anterior) dao.actualizar(nuevo.copy(actualizadoMs = instante.toEpochMilli()))
            }
            reposo.forEach { (d, bpm) ->
                val anterior = dao.reposoDe(d.toString())
                if (anterior == null) dao.insertar(ReposoEntidad(d.toString(), bpm, instante.toEpochMilli()))
                else if (anterior.bpm != bpm) dao.actualizar(ReposoEntidad(d.toString(), bpm, instante.toEpochMilli()))
            }
        }
    }

    companion object {
        /** Una sola lectura o restauración a la vez. */
        val cerrojo = Mutex()
    }
}

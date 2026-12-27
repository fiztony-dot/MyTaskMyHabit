package com.example.mistareasapp.core.notifications.tasks

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import com.example.mistareasapp.core.network.ApiClient
import com.example.mistareasapp.core.network.TareasApiRepository
import com.example.mistareasapp.data.tasks.Prioridad
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

class NotificacionReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val idTarea      = intent.getIntExtra("id_tarea", -1)
        val titulo       = intent.getStringExtra("titulo") ?: "Tarea pendiente"
        val descripcion  = intent.getStringExtra("descripcion")
        val pasoIndice   = intent.getIntExtra("paso_indice", 0)
        val priorProg    = intent.getStringExtra("prioridad_programada") ?: Prioridad.MEDIA.name
        val baseMsIntent = intent.getLongExtra("base_ms", 0L)

        val intentFecha = intent.getStringExtra("fecha_limite")?.let {
            try { LocalDate.parse(it) } catch (_: Exception) { null }
        }
        val intentHora = intent.getStringExtra("hora_limite")?.let {
            try { LocalTime.parse(it) } catch (_: Exception) { null }
        }

        if (idTarea == -1) return

        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                var mostrar = true
                var prioridadActual = try { Prioridad.valueOf(priorProg) } catch (_: Exception) { Prioridad.MEDIA }
                var prioridadCambio = false

                try {
                    ApiClient.initFromStorage(context)
                    val tarea = TareasApiRepository.obtenerTareaPorId(idTarea)
                    when {
                        tarea == null -> {
                            NotificationHelper.cancelarNotificacion(context, idTarea)
                            mostrar = false
                            Log.d("LOG-NOTIFICACION", "⏭️ Tarea $idTarea borrada, aviso suprimido")
                        }
                        tarea.estaCompletada -> {
                            NotificationHelper.cancelarNotificacion(context, idTarea)
                            mostrar = false
                            Log.d("LOG-NOTIFICACION", "⏭️ Tarea $idTarea completada, aviso suprimido")
                        }
                        // Check 1.2: fecha/hora originales cambiaron → alarma obsoleta
                        tarea.fechaLimite != intentFecha || tarea.horaLimite != intentHora -> {
                            mostrar = false
                            Log.d("LOG-NOTIFICACION", "⏭️ Tarea $idTarea fecha cambiada, aviso obsoleto suprimido")
                        }
                        else -> {
                            prioridadCambio = tarea.prioridad.name != priorProg
                            if (prioridadCambio) {
                                prioridadActual = tarea.prioridad
                                Log.d("LOG-NOTIFICACION", "🔄 Prioridad cambió en tarea $idTarea: ${tarea.prioridad}")
                            }
                        }
                    }
                } catch (e: Exception) {
                    Log.w("LOG-NOTIFICACION", "Sin red al verificar tarea $idTarea: ${e.message}")
                }

                if (mostrar) {
                    // La base puede haber sido pospuesta; si no, usar la del intent
                    val baseMs = NotificationCache.obtenerBasePospuesta(context, idTarea)
                        ?: baseMsIntent.takeIf { it > 0 }
                        ?: intentFecha?.let {
                            val hora = intentHora ?: LocalTime.of(9, 0)
                            it.atTime(hora).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
                        }
                        ?: return@launch

                    val secuencia = SecuenciaAvisos.calcular(prioridadActual, baseMs)
                    val ahora = System.currentTimeMillis()

                    // Determinar qué paso mostrar y cuál programar después
                    val pasoMostrar: PasoAviso
                    val pasoProgramar: PasoAviso?

                    if (prioridadCambio) {
                        // Prioridad cambió: mostrar el primero futuro de la nueva secuencia
                        val primerFuturo = secuencia.drop(1).firstOrNull { it.triggerMs > ahora }
                            ?: secuencia.first()
                        pasoMostrar  = primerFuturo
                        pasoProgramar = secuencia.drop(primerFuturo.indice + 1).firstOrNull { it.triggerMs > ahora }
                    } else {
                        pasoMostrar  = secuencia.getOrElse(pasoIndice) { secuencia.last() }
                        pasoProgramar = secuencia.drop(pasoMostrar.indice + 1).firstOrNull { it.triggerMs > ahora }
                    }

                    // Defensa: si el alarm se disparó retrasado y ahora estamos en ventana silenciosa,
                    // suprimir el aviso y programar el siguiente paso válido fuera de la ventana
                    if (SecuenciaAvisos.estaEnVentana(ahora)) {
                        val horaOriginal = java.time.Instant.ofEpochMilli(pasoMostrar.triggerMs)
                            .atZone(ZoneId.systemDefault()).toLocalTime()
                        Log.d("LOG-NOTIFICACION", "🔇 Ventana silenciosa — aviso suprimido para '$titulo' (hora original: $horaOriginal)")

                        val tareaMinima = com.example.mistareasapp.data.tasks.Tarea(
                            id = idTarea, titulo = titulo, descripcion = descripcion,
                            fechaLimite = intentFecha, horaLimite = intentHora, prioridad = prioridadActual
                        )
                        val siguienteValido = secuencia.drop(pasoMostrar.indice + 1)
                            .firstOrNull { it.triggerMs > ahora && !SecuenciaAvisos.estaEnVentana(it.triggerMs) }
                        if (siguienteValido != null) {
                            NotificationHelper.programarAlarmaPaso(context, tareaMinima, baseMs, siguienteValido)
                            Log.d("LOG-NOTIFICACION", "⏭️ Siguiente paso válido: ${siguienteValido.indice} (${siguienteValido.fase}) programado")
                        } else {
                            NotificationHelper.cancelarAlarmaTipo(context, idTarea, 1)
                            Log.d("LOG-NOTIFICACION", "🏁 Sin pasos fuera de ventana para $idTarea")
                        }
                        return@launch
                    }

                    // Mostrar notificación (ID unificado = tareaId * 10)
                    mostrarNotificacion(context, idTarea, titulo, intentFecha, intentHora, descripcion, pasoMostrar, prioridadActual, baseMs)

                    // Programar siguiente paso como alarma tipo 1
                    if (pasoProgramar != null) {
                        // Reconstruir Tarea mínima para programarAlarmaPaso
                        val tareaMinima = com.example.mistareasapp.data.tasks.Tarea(
                            id = idTarea,
                            titulo = titulo,
                            descripcion = descripcion,
                            fechaLimite = intentFecha,
                            horaLimite = intentHora,
                            prioridad = prioridadActual
                        )
                        NotificationHelper.programarAlarmaPaso(context, tareaMinima, baseMs, pasoProgramar)
                        Log.d("LOG-NOTIFICACION", "⏭️ Siguiente paso ${pasoProgramar.indice} (${pasoProgramar.fase}) programado para tarea $idTarea")
                    } else {
                        NotificationHelper.cancelarAlarmaTipo(context, idTarea, 1)
                        Log.d("LOG-NOTIFICACION", "🏁 Secuencia completada para tarea $idTarea")
                    }
                }
            } finally {
                pendingResult.finish()
            }
        }
    }

    private fun mostrarNotificacion(
        context: Context,
        idTarea: Int,
        titulo: String,
        fechaLimite: LocalDate?,
        horaLimite: LocalTime?,
        descripcion: String?,
        paso: PasoAviso,
        prioridad: Prioridad,
        baseMs: Long
    ) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val notifId = idTarea * 10  // ID unificado: cada aviso reemplaza al anterior
        val notificacion = TareasNotificationChannel.construirNotificacion(
            context, idTarea, titulo, fechaLimite, horaLimite, descripcion, paso, prioridad, baseMs
        )
        nm.notify(notifId, notificacion)
        NotificationCache.registrarPasoMostrado(context, idTarea, paso.triggerMs)
        Log.d("LOG-NOTIFICACION", "✅ Aviso mostrado: $titulo paso ${paso.indice} (${paso.fase} k=${paso.kEnFase}) id=$notifId")
    }
}

package com.example.mistareasapp.core.notifications.tasks

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId

class ConciliacionAlarmReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        Log.d("SINCRONIZAR_WORKER", "⚡ Ciclo exacto disparado — ${LocalTime.now()}")
        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                ConciliadorAlarmas.conciliar(context)
            } catch (e: Exception) {
                Log.e("SINCRONIZAR_WORKER", "Error en ciclo exacto: ${e.message}")
            } finally {
                programarSiguienteCiclo(context)
                pendingResult.finish()
            }
        }
    }

    companion object {
        private const val REQUEST_CODE = 90001
        private const val INTERVALO_MS = 15 * 60_000L

        fun programarSiguienteCiclo(context: Context) {
            val zona = ZoneId.systemDefault()
            val siguiente = System.currentTimeMillis() + INTERVALO_MS

            val triggerMs = if (esCicloDentroDeVentana(siguiente, zona)) {
                proximoCicloWakeUp(System.currentTimeMillis(), zona)
            } else {
                siguiente
            }

            val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val pi = PendingIntent.getBroadcast(
                context, REQUEST_CODE,
                Intent(context, ConciliacionAlarmReceiver::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pi)

            if (triggerMs == siguiente) {
                Log.d("SINCRONIZAR_WORKER", "⏰ Siguiente ciclo exacto en 15 min")
            } else {
                val horaWakeUp = Instant.ofEpochMilli(triggerMs).atZone(zona).toLocalTime()
                Log.d("SINCRONIZAR_WORKER", "⏰ Siguiente ciclo exacto a las $horaWakeUp (ventana silenciosa → 07:45)")
            }
        }

        // Registrar solo si no hay cadena activa (idempotente); ventana-aware
        fun registrar(context: Context) {
            val existente = PendingIntent.getBroadcast(
                context, REQUEST_CODE,
                Intent(context, ConciliacionAlarmReceiver::class.java),
                PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
            )
            if (existente == null) {
                val zona = ZoneId.systemDefault()
                val ahora = System.currentTimeMillis()
                val triggerMs = if (esCicloDentroDeVentana(ahora, zona)) {
                    proximoCicloWakeUp(ahora, zona)
                } else {
                    ahora + INTERVALO_MS
                }

                val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
                val pi = PendingIntent.getBroadcast(
                    context, REQUEST_CODE,
                    Intent(context, ConciliacionAlarmReceiver::class.java),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pi)

                if (triggerMs == ahora + INTERVALO_MS) {
                    Log.d("SINCRONIZAR_WORKER", "✅ Cadena de alarmas exactas iniciada (cada 15 min, pausa 22:00–07:45)")
                } else {
                    val horaWakeUp = Instant.ofEpochMilli(triggerMs).atZone(zona).toLocalTime()
                    Log.d("SINCRONIZAR_WORKER", "✅ Cadena de alarmas exactas iniciada — primer ciclo a las $horaWakeUp (ventana silenciosa activa)")
                }
            }
        }

        // Returns true if the given time is within the cycle-skip window [22:00, 07:45)
        private fun esCicloDentroDeVentana(ms: Long, zona: ZoneId): Boolean {
            val hora = Instant.ofEpochMilli(ms).atZone(zona).toLocalTime()
            return hora >= SecuenciaAvisos.HORA_INICIO_SILENCIO || hora < SecuenciaAvisos.HORA_PRIMER_CICLO
        }

        // Next 07:45 that is strictly in the future
        private fun proximoCicloWakeUp(ahora: Long, zona: ZoneId): Long {
            val ahoraZdt = Instant.ofEpochMilli(ahora).atZone(zona)
            val hora = ahoraZdt.toLocalTime()
            val fecha = if (hora < SecuenciaAvisos.HORA_PRIMER_CICLO) {
                ahoraZdt.toLocalDate()
            } else {
                ahoraZdt.toLocalDate().plusDays(1)
            }
            return fecha.atTime(SecuenciaAvisos.HORA_PRIMER_CICLO).atZone(zona).toInstant().toEpochMilli()
        }
    }
}

package com.example.mistareasapp

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.example.mistareasapp.core.backup.BackupScheduler
import com.example.mistareasapp.core.health.EjercicioWorker
import com.example.mistareasapp.core.health.LecturaPrimerPlano
import com.example.mistareasapp.core.notifications.habits.HabitoAlertaNavigation
import com.example.mistareasapp.core.notifications.habits.HabitoAlertaScheduler
import com.example.mistareasapp.core.notifications.tasks.FaseAviso
import com.example.mistareasapp.core.notifications.tasks.NotificationHelper
import com.example.mistareasapp.core.notifications.tasks.NotificationCache
import com.example.mistareasapp.core.notifications.tasks.SecuenciaAvisos
import com.example.mistareasapp.core.notifications.tasks.TareaNavigacion
import com.example.mistareasapp.core.notifications.tasks.ConciliacionAlarmReceiver
import com.example.mistareasapp.core.notifications.tasks.SincronizarAlarmasWorker
import com.example.mistareasapp.core.notifications.tasks.TareasNotificationChannel
import com.example.mistareasapp.data.health.sincro.SincroEjercicio
import com.example.mistareasapp.data.tasks.Prioridad
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import com.example.mistareasapp.ui.screens.SplashScreen
import com.example.mistareasapp.ui.screens.auth.AuthGate
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        BackupScheduler.registrar(this)
        EjercicioWorker.registrar(this)
        SincroEjercicio.iniciar(this)
        HabitoAlertaScheduler.registrar(this)
        TareasNotificationChannel.inicializar(this)
        SincronizarAlarmasWorker.registrar(this)
        ConciliacionAlarmReceiver.registrar(this)
        recibirAlertaHabito(intent)
        recibirTareaNotif(intent)

        setContent {
            var mostrarSplash by remember { mutableStateOf(true) }

            if (mostrarSplash) {
                SplashScreen(onComplete = { mostrarSplash = false })
            } else {
                AuthGate {
                    MisTareasApp()
                }

                LaunchedEffect(Unit) {
                    delay(1000)
                    solicitarIgnorarOptimizacionBateria()
                }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        // Cada vez que la app pasa a primer plano, no solo al arrancar
        LecturaPrimerPlano.lanzar(this)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        recibirAlertaHabito(intent)
        recibirTareaNotif(intent)
    }

    private fun recibirAlertaHabito(intent: Intent?) {
        intent?.getLongExtra(EXTRA_HABITO_ALERTA_ID, -1L)?.takeIf { it >= 0L }?.let {
            HabitoAlertaNavigation.setPending(it)
        }
    }

    private fun recibirTareaNotif(intent: Intent?) {
        val tareaId = intent?.getIntExtra(EXTRA_TAREA_NOTIF_ID, -1)?.takeIf { it >= 0 } ?: return
        TareaNavigacion.setPending(tareaId)

        // Si el aviso estaba en fase CORTA → saltar a la primera fase LARGA
        val faseStr = intent.getStringExtra("paso_fase") ?: return
        val fase = try { FaseAviso.valueOf(faseStr) } catch (_: Exception) { return }
        if (fase != FaseAviso.CORTA) return

        val prioridadStr = intent.getStringExtra("prioridad") ?: return
        val prioridad = try { Prioridad.valueOf(prioridadStr) } catch (_: Exception) { return }
        val baseMs = intent.getLongExtra("base_ms", 0L).takeIf { it > 0L } ?: return
        val ahora = System.currentTimeMillis()

        val secuencia = SecuenciaAvisos.calcular(prioridad, baseMs)
        val primerLarga = SecuenciaAvisos.primerPasoLarga(secuencia, ahora) ?: run {
            NotificationHelper.cancelarAlarmaTipo(this, tareaId, 1)
            return
        }

        val fechaLimite = intent.getStringExtra("fecha_limite")?.let {
            try { LocalDate.parse(it) } catch (_: Exception) { null }
        }
        val horaLimite = intent.getStringExtra("hora_limite")?.let {
            try { LocalTime.parse(it) } catch (_: Exception) { null }
        }
        val titulo = intent.getStringExtra("titulo") ?: "Tarea"
        val descripcion = intent.getStringExtra("descripcion")

        val tareaMinima = com.example.mistareasapp.data.tasks.Tarea(
            id = tareaId,
            titulo = titulo,
            descripcion = descripcion,
            fechaLimite = fechaLimite,
            horaLimite = horaLimite,
            prioridad = prioridad
        )
        NotificationHelper.programarAlarmaPaso(this, tareaMinima, baseMs, primerLarga)
        android.util.Log.d("LOG-NOTIFICACION", "⏭ Aviso abierto: saltando a fase LARGA paso ${primerLarga.indice} para tarea $tareaId")
    }

    private fun solicitarIgnorarOptimizacionBateria() {
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        if (!pm.isIgnoringBatteryOptimizations(packageName)) {
            try {
                val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                    data = Uri.parse("package:$packageName")
                }
                startActivity(intent)
            } catch (e: Exception) {
                android.util.Log.e("BATERIA", "Fallo al abrir: ${e.message}")
            }
        }
    }

    companion object {
        const val EXTRA_HABITO_ALERTA_ID = "habito_alerta_id"
        const val EXTRA_TAREA_NOTIF_ID   = "tarea_notif_id"
    }
}

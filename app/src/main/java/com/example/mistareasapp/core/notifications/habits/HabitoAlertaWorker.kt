package com.example.mistareasapp.core.notifications.habits

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.example.mistareasapp.MainActivity
import com.example.mistareasapp.data.AppDatabase
import com.example.mistareasapp.data.habits.FrecuenciaHabito
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.time.DayOfWeek
import java.time.LocalDateTime

class HabitoAlertaWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        runCatching {
            val ahora = LocalDateTime.now()
            val avisos = applicationContext.getSharedPreferences("habitos_avisos", Context.MODE_PRIVATE)
            val control = ControlAvisos(
                leer = { avisos.getString(it.toString(), null) },
                guardar = { id, valor -> avisos.edit().putString(id.toString(), valor).apply() }
            )
            val dao = AppDatabase.getDatabase(applicationContext).habitoDao()
            // Una pausa programada que empieza hoy tiene que callar el aviso aunque no se haya abierto la app
            dao.ponerAlDiaPausas(ahora.toLocalDate())
            dao.obtenerHabitosConAlertaActiva().forEach { habito ->
                val hora = habito.horaAlerta ?: return@forEach
                val momento = HabitoAlertaEvaluador.momentoPendiente(hora, ahora) ?: return@forEach
                if (control.yaAvisado(habito.id, momento)) return@forEach
                // La alerta se evalúa contra el día al que pertenece, que puede ser ayer
                val hoy = momento.toLocalDate()
                val deAyer = hoy.isBefore(ahora.toLocalDate())
                if (deAyer && habito.fechaInicio.isAfter(hoy)) return@forEach

                // Load only the historial needed for the evaluation window,
                // not the full history (which could be thousands of rows per habit).
                val historial = when (habito.frecuencia) {
                    FrecuenciaHabito.SEMANAL -> {
                        val inicio = hoy.with(DayOfWeek.MONDAY)
                        dao.obtenerHistorialEntreFechas(habito.id, inicio, hoy)
                    }
                    FrecuenciaHabito.MENSUAL -> {
                        val inicio = hoy.withDayOfMonth(1)
                        dao.obtenerHistorialEntreFechas(habito.id, inicio, hoy)
                    }
                    FrecuenciaHabito.DIARIA -> {
                        val entrada = dao.obtenerProgresoDiario(habito.id, hoy)
                        if (entrada != null) listOf(entrada) else emptyList()
                    }
                }

                val resultado = HabitoAlertaEvaluador.evaluar(
                    habito,
                    momento,
                    historial.filter { it.fecha == hoy }.maxByOrNull { it.id },
                    historial
                ) ?: return@forEach
                mostrarNotificacion(habito.id, habito.nombre, resultado, deAyer)
                control.marcar(habito.id, momento)
            }
            Result.success()
        }.getOrElse { Result.retry() }
    }

    private fun mostrarNotificacion(idHabito: Long, nombre: String, resultado: HabitoAlertaResultado, deAyer: Boolean) {
        val manager = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(CANAL, "Hábitos", NotificationManager.IMPORTANCE_HIGH)
            )
        }
        val intent = Intent(applicationContext, MainActivity::class.java).apply {
            putExtra(MainActivity.EXTRA_HABITO_ALERTA_ID, idHabito)
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            applicationContext,
            idHabito.toInt(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val texto = textoAlerta(nombre, resultado, deAyer)
        manager.notify(idHabito.toInt(), NotificationCompat.Builder(applicationContext, CANAL)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(nombre)
            .setContentText(texto)
            .setStyle(NotificationCompat.BigTextStyle().bigText(texto))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(pendingIntent)
            .setAutoCancel(true)
            .build())
    }

    companion object {
        const val CANAL = "habitos_canal"
        const val NOMBRE_TRABAJO = "alertas_habitos_periodicas"
    }
}
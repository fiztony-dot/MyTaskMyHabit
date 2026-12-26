package com.example.mistareasapp.data.habits.sincro

import com.example.mistareasapp.data.habits.CopiasHabitos
import android.content.Context
import android.os.FileObserver
import android.util.Log
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import com.example.mistareasapp.core.network.AuthManager
import com.example.mistareasapp.data.habits.migracion.EstadoMigracion
import com.example.mistareasapp.data.habits.migracion.leerHabitosLocales
import com.example.mistareasapp.data.habits.migracion.preparar
import java.io.File
import java.time.Instant
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Punto único de la sincronización. La base de datos lo arranca al abrirse, así que cubre la
 * app y los workers. Solo lee de Room.
 *
 * Está inactiva hasta que en este móvil se ha hecho la subida inicial.
 */
object SincroHabitos {
    private const val TAG = "HABITOS_SINCRO"
    private const val ENVIO = "habitos_envio"
    private const val RECONCILIACION = "habitos_reconciliacion"
    private const val RECONCILIACION_YA = "habitos_reconciliacion_ya"

    private val ambito = CoroutineScope(
        SupervisorJob() + Dispatchers.IO +
            CoroutineExceptionHandler { _, e -> Log.w(TAG, "Error: ${e.javaClass.simpleName}") }
    )
    private var almacenUnico: AlmacenSincro? = null

    @Synchronized
    fun almacen(context: Context): AlmacenSincro =
        almacenUnico ?: AlmacenSincro(File(context.filesDir, "habitos_sincro.json")).also { almacenUnico = it }

    suspend fun activa(context: Context): Boolean = EstadoMigracion.ultimaSubida(context).first() != null

    private const val BASE = "tareas_db"
    private var vigilante: FileObserver? = null

    /** Se puede llamar muchas veces: solo arranca una vez por proceso. */
    @Synchronized
    fun iniciar(context: Context) {
        CopiasHabitos.iniciar(context)
        if (vigilante != null) return
        val cambios = Channel<String>(Channel.CONFLATED)
        // Se vigila el fichero y no la instancia de Room: así se ve cualquier escritura, también
        // las de importaciones, restauraciones y las posteriores a que se cierre la base
        val carpeta = context.getDatabasePath(BASE).parentFile!!.apply { mkdirs() }
        @Suppress("DEPRECATION") // el constructor con File exige API 29
        vigilante = object : FileObserver(carpeta.path, MODIFY or CLOSE_WRITE or MOVED_TO or CREATE) {
            override fun onEvent(event: Int, path: String?) {
                if (path == BASE) cambios.trySend(Instant.now().toString())
            }
        }.also { it.startWatching() }

        ambito.launch {
            delay(5_000) // margen para que termine de abrirse la base
            runCatching { ponerAlDia(context) }.onFailure(::anotarFallo)
            for (cuando in cambios) {
                // Espera a que pasen dos segundos sin escrituras: agrupa los cambios seguidos
                while (withTimeoutOrNull(2_000) { cambios.receive() } != null) Unit
                runCatching {
                    if (detectarCambios(context, cuando).pendientes.isNotEmpty()) programarEnvio(context)
                }.onFailure(::anotarFallo)
            }
        }
        observarSesionYSubidaInicial(context)
    }

    private fun anotarFallo(e: Throwable) {
        Log.w(TAG, "Error: ${e.javaClass.simpleName}")
    }

    private fun observarSesionYSubidaInicial(context: Context) {
        ambito.launch {
            AuthManager.tokenFlow(context).filterNotNull().distinctUntilChanged().collect {
                // Sesión nueva: se reanuda la cola
                if (almacen(context).leer().sesionCaducada) {
                    almacen(context).actualizar { it.copy(sesionCaducada = false) }
                    programarEnvio(context, 0)
                }
            }
        }
        ambito.launch {
            EstadoMigracion.ultimaSubida(context).filterNotNull().distinctUntilChanged().collect {
                if (!almacen(context).leer().iniciado) ponerAlDia(context)
            }
        }
    }

    private suspend fun ponerAlDia(context: Context) {
        if (!activa(context)) return
        val estado = detectarCambios(context)
        programarReconciliacionDiaria(context)
        if (!estado.reconciliado) reconciliarYa(context)
        if (estado.pendientes.isNotEmpty()) programarEnvio(context)
    }

    /** Lee Room y anota en la cola lo que haya cambiado. */
    suspend fun detectarCambios(
        context: Context,
        cuando: String = Instant.now().toString(),
        permitirMasivo: Boolean = false
    ): EstadoSincro {
        if (!activa(context)) return almacen(context).leer()
        return almacen(context).actualizar { estado ->
            val actual = filasActuales(preparar(leerHabitosLocales(context, enTransaccion = false)))
            // La primera vez no se sabe qué hay en la nube: lo resuelve la reconciliación
            if (!estado.iniciado) estado.copy(iniciado = true, huellas = actual.mapValues { huella(it.value) })
            else detectar(estado, actual, cuando, permitirMasivo)
        }
    }

    private val conRed = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    fun programarEnvio(context: Context, esperaSegundos: Long = 5) {
        val trabajo = OneTimeWorkRequestBuilder<EnvioHabitosWorker>()
            .setConstraints(conRed)
            .setInitialDelay(esperaSegundos, TimeUnit.SECONDS)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        // Sustituir reinicia la espera y así se agrupan los cambios cercanos
        WorkManager.getInstance(context).enqueueUniqueWork(ENVIO, ExistingWorkPolicy.REPLACE, trabajo)
    }

    private fun programarReconciliacionDiaria(context: Context) {
        val trabajo = PeriodicWorkRequestBuilder<ReconciliacionHabitosWorker>(1, TimeUnit.DAYS)
            .setConstraints(
                Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).setRequiresBatteryNotLow(true).build()
            )
            .setInitialDelay(1, TimeUnit.DAYS)
            .build()
        WorkManager.getInstance(context)
            .enqueueUniquePeriodicWork(RECONCILIACION, ExistingPeriodicWorkPolicy.KEEP, trabajo)
    }

    private fun reconciliarYa(context: Context) {
        val trabajo = OneTimeWorkRequestBuilder<ReconciliacionHabitosWorker>().setConstraints(conRed).build()
        WorkManager.getInstance(context)
            .enqueueUniqueWork(RECONCILIACION_YA, ExistingWorkPolicy.KEEP, trabajo)
    }
}

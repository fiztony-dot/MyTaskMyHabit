package com.example.mistareasapp.data.health.sincro

import android.content.Context
import android.util.Log
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.example.mistareasapp.core.network.ApiClient
import com.example.mistareasapp.core.network.AuthManager
import com.example.mistareasapp.data.health.SaludDatabase
import com.example.mistareasapp.data.health.saludSana
import io.ktor.client.HttpClient
import io.ktor.client.engine.okhttp.OkHttp
import java.io.File
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val TAG = "EJERCICIO_NUBE"

/** El envío del ejercicio en este móvil: interruptor, trabajos de fondo y sesión. */
object SincroEjercicio {
    private const val ENVIO = "ejercicio_envio"
    private const val RECONCILIACION = "ejercicio_reconciliacion"

    private val ambito = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var almacenUnico: AlmacenEnvio? = null
    private var iniciado = false

    @Synchronized
    fun almacen(context: Context): AlmacenEnvio =
        almacenUnico ?: AlmacenEnvio(File(context.applicationContext.filesDir, FICHERO_ENVIO_EJERCICIO))
            .also { almacenUnico = it }

    // El cliente de la app pone https y el token: hacia el servidor falso local no sirve ninguno
    private val clienteLocal by lazy { HttpClient(OkHttp) }

    private fun clientePara(url: String) = if (url == ApiClient.BASE_URL) ApiClient.client else clienteLocal

    fun enviador(context: Context): EnviadorEjercicio {
        val app = context.applicationContext
        return EnviadorEjercicio(
            { SaludDatabase.obtener(app) },
            almacen(app),
            urlNube(app)?.let { ApiEjercicio(clientePara(it), it) }
        )
    }

    fun activar(context: Context, activo: Boolean) {
        almacen(context).actualizar { it.copy(activo = activo, sesionCaducada = false, ultimoError = null) }
        if (activo) {
            programarReconciliacion(context)
            programarEnvio(context, 0)
        } else {
            WorkManager.getInstance(context).apply {
                cancelUniqueWork(ENVIO)
                cancelUniqueWork(RECONCILIACION)
            }
        }
    }

    /**
     * Al empezar de cero: interruptor apagado y nada dado por enviado. Sin esto, la relectura
     * mandaría `etiqueta: null` encima de las etiquetas que ya están en la nube.
     */
    fun apagarYOlvidar(context: Context) {
        almacen(context).actualizar { EstadoEnvio() }
        // Apagado, los trabajos ya no hacen nada: si no se pueden cancelar, no pasa nada
        runCatching { activar(context, false) }
    }

    /** Tras importar, etiquetar o restaurar: si hay algo nuevo, programa el envío. */
    suspend fun trasCambios(context: Context) {
        if (!almacen(context).leer().activo) return
        try {
            if (!saludSana(context)) return
            enviador(context).anotar()
            if (almacen(context).leer().porEnviar > 0) programarEnvio(context)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Error: ${e.javaClass.simpleName}")
        }
    }

    private val conRed = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    fun programarEnvio(context: Context, esperaSegundos: Long = 5) {
        val trabajo = OneTimeWorkRequestBuilder<EnvioEjercicioWorker>()
            .setConstraints(conRed)
            .setInitialDelay(esperaSegundos, TimeUnit.SECONDS)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(ENVIO, ExistingWorkPolicy.REPLACE, trabajo)
    }

    private fun programarReconciliacion(context: Context) {
        val trabajo = PeriodicWorkRequestBuilder<EnvioEjercicioWorker>(1, TimeUnit.DAYS)
            .setConstraints(conRed)
            .setInitialDelay(1, TimeUnit.DAYS)
            .build()
        WorkManager.getInstance(context)
            .enqueueUniquePeriodicWork(RECONCILIACION, ExistingPeriodicWorkPolicy.KEEP, trabajo)
    }

    /** Al arrancar la app. Con el interruptor apagado no hace nada más que escuchar la sesión. */
    @Synchronized
    fun iniciar(context: Context) {
        if (iniciado) return
        iniciado = true
        val app = context.applicationContext
        ambito.launch {
            if (almacen(app).leer().activo) {
                programarReconciliacion(app)
                trasCambios(app)
            }
        }
        ambito.launch {
            AuthManager.tokenFlow(app).filterNotNull().distinctUntilChanged().collect {
                // Sesión nueva: se reanuda el envío
                val estado = almacen(app).leer()
                if (estado.activo && estado.sesionCaducada) {
                    almacen(app).actualizar { it.copy(sesionCaducada = false, ultimoError = null) }
                    programarEnvio(app, 0)
                }
            }
        }
    }
}

/** Sirve para el envío tras un cambio y para la reconciliación diaria: compara y manda lo que difiera. */
class EnvioEjercicioWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val ctx = applicationContext
        val almacen = SincroEjercicio.almacen(ctx)
        if (!almacen.leer().activo || !saludSana(ctx)) return@withContext Result.success()
        if (AuthManager.getToken(ctx) == null) {
            almacen.actualizar { it.copy(sesionCaducada = true, ultimoError = "sesion_caducada") }
            return@withContext Result.success()
        }
        ApiClient.initFromStorage(ctx)
        if (SincroEjercicio.enviador(ctx).enviar()) Result.success() else Result.retry()
    }
}

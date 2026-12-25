package com.example.mistareasapp.data.habits.sincro

import android.content.Context
import android.util.Log
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.example.mistareasapp.core.network.ApiClient
import com.example.mistareasapp.core.network.AuthManager
import com.example.mistareasapp.data.habits.migracion.ApiHabitos
import com.example.mistareasapp.data.habits.migracion.ErrorNube
import com.example.mistareasapp.data.habits.migracion.leerHabitosLocales
import com.example.mistareasapp.data.habits.migracion.preparar
import java.time.Instant
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val TAG = "HABITOS_SINCRO"

/** Parte común: inactiva o con la sesión caducada no hace nada; los fallos no avisan al usuario. */
private suspend fun conSesion(context: Context, trabajo: suspend (AlmacenSincro) -> Unit): androidx.work.ListenableWorker.Result =
    withContext(Dispatchers.IO) {
        val almacen = SincroHabitos.almacen(context)
        if (!SincroHabitos.activa(context) || almacen.leer().sesionCaducada) {
            return@withContext androidx.work.ListenableWorker.Result.success()
        }
        try {
            if (AuthManager.getToken(context) == null) throw ErrorNube.SesionCaducada()
            ApiClient.initFromStorage(context)
            trabajo(almacen)
            androidx.work.ListenableWorker.Result.success()
        } catch (e: CancellationException) {
            throw e
        } catch (e: ErrorNube) {
            Log.w(TAG, "Fallo: ${e.javaClass.simpleName}")
            var reintentar = false
            almacen.actualizar { estado -> trasError(estado, e).also { reintentar = it.second }.first }
            if (reintentar) androidx.work.ListenableWorker.Result.retry() else androidx.work.ListenableWorker.Result.success()
        } catch (e: Exception) {
            Log.w(TAG, "Error: ${e.javaClass.simpleName}")
            androidx.work.ListenableWorker.Result.retry()
        }
    }

class EnvioHabitosWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = conSesion(applicationContext) { almacen ->
        SincroHabitos.detectarCambios(applicationContext)
        // Más de una vuelta por si se marca algo mientras se envía
        var vueltas = 0
        do {
            val actual = filasActuales(preparar(leerHabitosLocales(applicationContext, enTransaccion = false)))
            enviarCola(almacen, actual, ApiHabitos::enviarCambios)
        } while (almacen.leer().pendientes.values.any { !it.borrar } && ++vueltas < 3)
        val estado = almacen.actualizar { it.copy(ultimaCorrecta = Instant.now().toString(), ultimoError = null) }
        Log.i(TAG, "Envío: pendientes=${estado.pendientes.size} rechazadas=${estado.rechazadas.size}")
    }
}

class ReconciliacionHabitosWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = conSesion(applicationContext) { almacen ->
        // Primero la nube y después Room: un cambio intermedio se reenvía, nunca se borra
        val servidor = ApiHabitos.leerTodo()
        val estado = almacen.actualizar { estado ->
            val actual = filasActuales(preparar(leerHabitosLocales(applicationContext, enTransaccion = false)))
            reconciliar(estado, actual, servidor, Instant.now().toString())
        }
        Log.i(TAG, "Reconciliación: pendientes=${estado.pendientes.size} retenidos=${estado.borradosRetenidos}")
        SincroHabitos.programarEnvio(applicationContext, 0)
    }
}

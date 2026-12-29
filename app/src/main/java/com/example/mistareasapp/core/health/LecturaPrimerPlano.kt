package com.example.mistareasapp.core.health

import android.content.Context
import android.util.Log
import com.example.mistareasapp.data.health.SaludDatabase
import com.example.mistareasapp.data.health.saludSana
import com.example.mistareasapp.data.health.sincro.SincroEjercicio
import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/** Deja pasar una sola lectura a la vez y como mucho una cada [INTERVALO_MS]. */
class PuertaLectura(private val ahora: () -> Long = System::currentTimeMillis) {
    private val enMarcha = AtomicBoolean(false)
    private var ultimoIntentoMs: Long? = null

    /** [ultimaLecturaMs] es la última hecha por cualquier vía. true si se ha ejecutado [leer]. */
    suspend fun pasar(ultimaLecturaMs: Long?, leer: suspend () -> Unit): Boolean {
        if (!enMarcha.compareAndSet(false, true)) return false
        try {
            val instante = ahora()
            // Una marca posterior a «ahora» (reloj atrasado) no bloquea
            val reciente = listOfNotNull(ultimaLecturaMs, ultimoIntentoMs).any { instante - it in 0 until INTERVALO_MS }
            if (reciente) return false
            ultimoIntentoMs = instante
            leer()
            return true
        } finally {
            enMarcha.set(false)
        }
    }

    companion object {
        const val INTERVALO_MS = 10 * 60_000L
    }
}

/** Lee lo nuevo cuando la app pasa a primer plano. Sin permisos, función o primera importación, no hace nada. */
object LecturaPrimerPlano {
    private val puerta = PuertaLectura()
    private val ambito = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    fun lanzar(context: Context) {
        val ctx = context.applicationContext
        ambito.launch {
            try {
                // Si ya hay una lectura (pantalla o segundo plano), no se encola otra
                if (ImportadorEjercicio.cerrojo.isLocked) return@launch
                val almacen = AlmacenEjercicio.de(ctx)
                val estado = almacen.leer()
                if (estado.importados.isEmpty() || estado.avance != null) return@launch
                puerta.pasar(estado.ultimaLecturaMs) {
                    if (!saludSana(ctx)) return@pasar
                    val fuente = fuenteSalud(ctx) ?: return@pasar
                    if (fuente.permisos().datos.isEmpty()) return@pasar
                    ImportadorEjercicio(fuente, SaludDatabase.obtener(ctx), almacen).leer()
                    SincroEjercicio.trasCambios(ctx)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("EJERCICIO", "Primer plano: ${e.javaClass.simpleName}")
            }
        }
    }
}

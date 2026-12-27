package com.example.mistareasapp.core.tasks

import android.content.Context
import com.example.mistareasapp.core.network.TareasApiRepository
import com.example.mistareasapp.core.notifications.tasks.NotificationHelper
import com.example.mistareasapp.data.tasks.Tarea
import java.time.LocalDate

object LogicaCompletarTarea {

    // Devuelve true si se completó, false si ya estaba completada o fue borrada (no es un error).
    // Lanza excepción solo ante fallos reales de red o del servidor.
    suspend fun completarPorId(tareaId: Int, context: Context): Boolean {
        val tarea = TareasApiRepository.obtenerTareaPorId(tareaId) ?: return false  // 404 → borrada
        if (tarea.estaCompletada) return false                                       // ya completada
        completar(tarea, context)
        return true
    }

    suspend fun completar(tarea: Tarea, context: Context) {
        TareasApiRepository.completar(tarea, true)
        NotificationHelper.cancelarNotificacion(context, tarea.id)

        if (tarea.repeticion != "Sin repetición" && tarea.fechaLimite != null) {
            val nuevaFecha = siguienteFecha(tarea.fechaLimite, tarea.repeticion)
            val nuevoContador = tarea.repeticionContador + 1
            val limiteVeces = tarea.repeticionVeces != null && nuevoContador >= tarea.repeticionVeces
            val limiteFin = tarea.repeticionFin != null && !nuevaFecha.isBefore(tarea.repeticionFin)
            if (!limiteVeces && !limiteFin) {
                val nuevaTarea = tarea.copy(
                    id = 0,
                    estaCompletada = false,
                    fechaLimite = nuevaFecha,
                    fechaCreacion = System.currentTimeMillis(),
                    repeticionContador = nuevoContador
                )
                val nuevoId = TareasApiRepository.insertar(nuevaTarea).toInt()
                NotificationHelper.programarNotificacion(context, nuevaTarea.copy(id = nuevoId))
            }
        }
    }

    fun siguienteFecha(fechaActual: LocalDate, repeticion: String): LocalDate = when (repeticion) {
        "Una vez al día" -> fechaActual.plusDays(1)
        "Una vez a la semana" -> fechaActual.plusWeeks(1)
        "Una vez al mes" -> fechaActual.plusMonths(1)
        "Una vez al año" -> fechaActual.plusYears(1)
        "Cada domingo" -> fechaActual.plusWeeks(1)
        "Día 1 de cada mes" -> fechaActual.plusMonths(1).withDayOfMonth(1)
        else -> fechaActual
    }
}

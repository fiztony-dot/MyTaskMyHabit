package com.example.mistareasapp.core.notifications.habits

import java.time.LocalDateTime

/** Recuerda la última alerta avisada de cada hábito para no repetirla. */
class ControlAvisos(
    private val leer: (Long) -> String?,
    private val guardar: (Long, String) -> Unit
) {
    fun yaAvisado(habitoId: Long, momento: LocalDateTime) = leer(habitoId) == momento.toString()
    fun marcar(habitoId: Long, momento: LocalDateTime) = guardar(habitoId, momento.toString())
}

package com.example.mistareasapp.core.notifications.tasks

object TareaNavigacion {
    private var pendingTareaId: Int? = null

    fun setPending(tareaId: Int) {
        pendingTareaId = tareaId
    }

    fun consume(): Int? {
        val id = pendingTareaId
        pendingTareaId = null
        return id
    }
}

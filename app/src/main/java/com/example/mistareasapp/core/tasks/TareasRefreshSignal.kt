package com.example.mistareasapp.core.tasks

import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.asSharedFlow

object TareasRefreshSignal {
    private val _signal = MutableSharedFlow<Unit>(
        extraBufferCapacity = 1,
        onBufferOverflow = BufferOverflow.DROP_OLDEST
    )
    val signal = _signal.asSharedFlow()

    fun emit() {
        _signal.tryEmit(Unit)
    }
}

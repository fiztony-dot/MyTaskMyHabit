package com.example.mistareasapp.core.network

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

/** El Worker no ha podido comprobar la sesión (503). No es una sesión caducada: se puede reintentar. */
object AvisoSesion {
    private val _sinComprobar = MutableStateFlow(false)
    val sinComprobar = _sinComprobar.asStateFlow()

    /** Se llama con cada respuesta: la marca se quita sola en cuanto una petición vuelve a ir bien. */
    fun ver(codigo: Int, cabecera: String?) {
        if (codigo == 503 && cabecera == "no-comprobada") _sinComprobar.value = true
        else if (codigo in 200..299) _sinComprobar.value = false
    }
}

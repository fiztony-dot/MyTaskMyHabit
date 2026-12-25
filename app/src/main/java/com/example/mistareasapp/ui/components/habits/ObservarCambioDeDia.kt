package com.example.mistareasapp.ui.components.habits

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner

/** Avisa al volver a primer plano y cuando el sistema cambia de día, hora o zona. */
@Composable
fun ObservarCambioDeDia(alCambiar: () -> Unit) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val accion by rememberUpdatedState(alCambiar)
    DisposableEffect(context, lifecycleOwner) {
        val receptor = object : BroadcastReceiver() {
            override fun onReceive(c: Context?, intent: Intent?) = accion()
        }
        val filtro = IntentFilter().apply {
            addAction(Intent.ACTION_DATE_CHANGED)
            addAction(Intent.ACTION_TIME_CHANGED)
            addAction(Intent.ACTION_TIMEZONE_CHANGED)
        }
        ContextCompat.registerReceiver(context, receptor, filtro, ContextCompat.RECEIVER_NOT_EXPORTED)
        // Al añadirlo con la pantalla ya activa, el observador recibe ON_RESUME al momento
        val observador = LifecycleEventObserver { _, evento ->
            if (evento == Lifecycle.Event.ON_RESUME) accion()
        }
        lifecycleOwner.lifecycle.addObserver(observador)
        onDispose {
            context.unregisterReceiver(receptor)
            lifecycleOwner.lifecycle.removeObserver(observador)
        }
    }
}

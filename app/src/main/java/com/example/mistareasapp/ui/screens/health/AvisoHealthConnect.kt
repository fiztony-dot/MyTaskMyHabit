package com.example.mistareasapp.ui.screens.health

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.example.mistareasapp.core.health.EstadoHealthConnect

/** No muestra nada si Health Connect está disponible. */
@Composable
fun AvisoHealthConnect(estado: EstadoHealthConnect, modifier: Modifier = Modifier) {
    if (estado == EstadoHealthConnect.DISPONIBLE) return
    val context = LocalContext.current
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            if (estado == EstadoHealthConnect.HAY_QUE_ACTUALIZAR)
                "Health Connect necesita instalarse o actualizarse para leer los datos de ejercicio."
            else "Health Connect no está disponible en este móvil. Hace falta Android 9 o posterior.",
            color = MaterialTheme.colorScheme.error
        )
        if (estado == EstadoHealthConnect.HAY_QUE_ACTUALIZAR) {
            TextButton(onClick = {
                val tienda = Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("market://details?id=com.google.android.apps.healthdata")
                )
                runCatching { context.startActivity(tienda) }.onFailure {
                    Toast.makeText(context, "No se ha podido abrir Google Play", Toast.LENGTH_LONG).show()
                }
            }) { Text("Abrir Google Play") }
        }
    }
}

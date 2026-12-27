package com.example.mistareasapp.ui.screens.health

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.example.mistareasapp.data.health.sincro.EstadoEnvio
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val MOMENTO = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")

/** El interruptor del envío y su estado. Solo muestra recuentos y códigos. */
@Composable
fun SeccionNube(
    estado: EstadoEnvio,
    hayServidor: Boolean,
    verificacion: String?,
    verificando: Boolean,
    activar: (Boolean) -> Unit,
    enviarAhora: () -> Unit,
    verificar: () -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(
            Modifier.fillMaxWidth().toggleable(value = estado.activo, role = Role.Switch, onValueChange = activar),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Enviar a la nube", Modifier.weight(1f))
            Switch(checked = estado.activo, onCheckedChange = null)
        }
        Text(
            "Se envía una copia de tus entrenamientos (fecha y hora, tipo, título, etiqueta, duración, " +
                "distancia, calorías, pulso medio y máximo y tramos), los pasos de cada día con su distancia " +
                "y objetivo, y la frecuencia en reposo. No se envían las muestras de pulso. De la nube no se " +
                "borra nada: al apagarlo, lo ya enviado se queda allí.",
            style = MaterialTheme.typography.bodySmall
        )
        if (!hayServidor) {
            Text("En este emulador no hay servidor falso: no se envía nada.", color = MaterialTheme.colorScheme.error)
        }
        Text("Pendientes: ${if (estado.activo) estado.porEnviar.toString() else "—"}")
        val ultima = estado.ultimaCorrectaMs?.let {
            Instant.ofEpochMilli(it).atZone(ZoneId.systemDefault()).format(MOMENTO)
        }
        Text("Último envío correcto: ${ultima ?: "ninguno"}")
        Text("Último error: ${estado.ultimoError ?: "ninguno"}")
        if (estado.conError > 0) {
            val codigos = estado.pendientes.values.filter { it.conError }.mapNotNull { it.codigo }.distinct()
            Text(
                "Con error: ${estado.conError} (${codigos.joinToString()}). «Enviar ahora» lo reintenta.",
                color = MaterialTheme.colorScheme.error
            )
        }
        if (estado.sesionCaducada) {
            Text(
                "La sesión ha caducado. Cierra sesión y vuelve a entrar.",
                color = MaterialTheme.colorScheme.error
            )
        }
        Button(onClick = enviarAhora, enabled = estado.activo, modifier = Modifier.fillMaxWidth()) {
            Text("Enviar ahora")
        }
        OutlinedButton(
            onClick = verificar, enabled = estado.activo && !verificando, modifier = Modifier.fillMaxWidth()
        ) { Text("Verificar sin subir") }
        if (verificando) LinearProgressIndicator(Modifier.fillMaxWidth())
        verificacion?.let { Text(it) }
    }
}

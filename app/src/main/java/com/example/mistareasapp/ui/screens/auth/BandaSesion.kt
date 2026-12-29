package com.example.mistareasapp.ui.screens.auth

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.mistareasapp.core.tasks.TareasRefreshSignal
import com.example.mistareasapp.core.network.ApiClient
import io.ktor.client.request.get
import com.example.mistareasapp.core.network.AvisoSesion
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Banda inferior mientras no se puede comprobar la sesión, con «Reintentar». */
@Composable
fun BandaSesion(modifier: Modifier = Modifier) {
    val sinComprobar by AvisoSesion.sinComprobar.collectAsState()
    if (!sinComprobar) return
    val scope = rememberCoroutineScope()
    var probando by remember { mutableStateOf(false) }
    Surface(
        modifier = modifier.fillMaxWidth().navigationBarsPadding().padding(12.dp),
        color = MaterialTheme.colorScheme.inverseSurface,
        contentColor = MaterialTheme.colorScheme.inverseOnSurface,
        shape = MaterialTheme.shapes.medium,
    ) {
        Row(Modifier.padding(start = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("No se ha podido comprobar tu sesión. Sigue iniciada.", Modifier.weight(1f).padding(vertical = 12.dp))
            TextButton(enabled = !probando, onClick = {
                probando = true
                scope.launch {
                    try {
                        // la respuesta quita la banda sola; si va bien, se recargan las listas
                        if (ApiClient.client.get("/auth/me").status.value == 200) TareasRefreshSignal.emit()
                    } catch (e: CancellationException) {
                        throw e
                    } catch (_: Exception) {
                        // sin red: la banda sigue
                    }
                    probando = false
                }
            }) { Text(if (probando) "Probando…" else "Reintentar", color = MaterialTheme.colorScheme.inversePrimary) }
        }
    }
}

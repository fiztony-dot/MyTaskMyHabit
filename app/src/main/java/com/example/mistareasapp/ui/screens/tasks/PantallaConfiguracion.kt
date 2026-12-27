package com.example.mistareasapp.ui.screens.tasks

import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.navigation.NavController
import com.example.mistareasapp.core.notifications.tasks.TareasNotificationChannel
import com.example.mistareasapp.ui.components.tasks.MiuiGuiaDialog
import com.example.mistareasapp.viewmodel.Tasks.TareasViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PantallaConfiguracion(
    navController: NavController,
    viewModel: TareasViewModel,
    modifier: Modifier = Modifier.Companion
) {
    val context = LocalContext.current
    var mostrarGuiaMiui by remember { mutableStateOf(false) }

    if (mostrarGuiaMiui) {
        MiuiGuiaDialog(onDismiss = { mostrarGuiaMiui = false })
    }

    Scaffold(
        modifier = modifier,
        topBar = {
            TopAppBar(
                title = { Text("CONFIGURACIÓN") },
                navigationIcon = {
                    IconButton(onClick = { navController.popBackStack() }) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Atrás")
                    }
                }
            )
        }
    ) { padding ->
        Column(modifier = Modifier.Companion.padding(padding).verticalScroll(rememberScrollState()).padding(16.dp)) {

            // --- SECCIÓN: VISTAS ---
            Text(
                text = "Vistas",
                modifier = Modifier.Companion.padding(top = 16.dp, bottom = 8.dp)
            )

            ListItem(
                headlineContent = { Text("Mostrar tareas completadas") },
                supportingContent = { Text("Muestra u oculta las tareas marcadas como completadas") },
                trailingContent = {
                    Switch(
                        checked = viewModel.mostrarCompletadas,
                        onCheckedChange = { viewModel.cambiarVisibilidadCompletadas(it) }
                    )
                }
            )

            Spacer(modifier = Modifier.Companion.height(24.dp))

            // --- SECCIÓN: AVISOS ---
            Text(
                text = "Avisos",
                modifier = Modifier.Companion.padding(top = 8.dp, bottom = 8.dp)
            )

            ListItem(
                headlineContent = { Text("Ajustes de avisos del sistema") },
                supportingContent = { Text("Abre los ajustes de notificaciones del sistema para esta app") },
                trailingContent = {
                    TextButton(onClick = {
                        try {
                            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).apply {
                                    putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                                    putExtra(Settings.EXTRA_CHANNEL_ID, TareasNotificationChannel.CANAL_ID)
                                }
                            } else {
                                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                                    putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                                }
                            }
                            context.startActivity(intent)
                        } catch (_: Exception) { }
                    }) {
                        Text("Abrir")
                    }
                }
            )

            ListItem(
                headlineContent = { Text("Guía de ajustes del móvil") },
                supportingContent = { Text("Instrucciones para recibir avisos aunque la app esté cerrada") },
                trailingContent = {
                    TextButton(onClick = { mostrarGuiaMiui = true }) {
                        Text("Ver")
                    }
                }
            )

            Spacer(modifier = Modifier.Companion.height(24.dp))

            // Temporal (E1a): prueba de acceso a Health Connect
            ListItem(
                headlineContent = { Text("Ejercicio (prueba)") },
                supportingContent = { Text("Comprueba la lectura de Health Connect. No guarda nada") },
                trailingContent = {
                    TextButton(onClick = { navController.navigate("ejercicio_prueba") }) {
                        Text("Abrir")
                    }
                }
            )

            Spacer(modifier = Modifier.Companion.height(16.dp))
        }
    }
}

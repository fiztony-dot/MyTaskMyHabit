package com.example.mistareasapp.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.mistareasapp.data.baseDanadaPendiente
import com.example.mistareasapp.viewmodel.Tasks.TareasViewModel

/**
 * Si la base se encontró dañada, avisa antes de abrir la app: así no se vuelve a leer (ni se cierra
 * en bucle) y se puede restaurar. En un arranque normal solo comprueba que no existe la marca.
 */
@Composable
fun AvisoBaseDanada(contenido: @Composable () -> Unit) {
    val context = LocalContext.current
    val danada = remember { baseDanadaPendiente(context, "tareas_db") }
    var abrirIgualmente by remember { mutableStateOf(false) }
    var restaurando by remember { mutableStateOf(false) }
    // La de ejercicio va aparte: avisa, pero no impide usar el resto
    val saludDanada = remember { baseDanadaPendiente(context, "salud_db") }
    var avisoSaludVisto by rememberSaveable { mutableStateOf(false) }

    if (danada == null && saludDanada != null && !avisoSaludVisto) {
        Surface(Modifier.fillMaxSize()) {
            Column(
                Modifier.safeDrawingPadding().verticalScroll(rememberScrollState()).padding(24.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text("La base de ejercicio está dañada", style = MaterialTheme.typography.headlineSmall,
                    color = MaterialTheme.colorScheme.error)
                Text("No se ha borrado nada. Tareas, hábitos y compra no se ven afectados" +
                    if (saludDanada.copia != null) ". Hay una copia del fichero dañado en:" else ".")
                saludDanada.copia?.let { Text(it.absolutePath, style = MaterialTheme.typography.bodySmall) }
                Text("Para recuperar el ejercicio: «Copias de Seguridad» → «Restaurar copia de ejercicio». " +
                    "Si no tienes ninguna, en «Ejercicio» puedes empezar de cero.")
                Button(onClick = { avisoSaludVisto = true }, modifier = Modifier.fillMaxWidth()) {
                    Text("Seguir usando la app")
                }
            }
        }
    } else if (danada == null || abrirIgualmente) {
        contenido()
    } else {
        Surface(Modifier.fillMaxSize()) {
            Box(Modifier.safeDrawingPadding()) {
                if (restaurando) {
                    BackHandler { restaurando = false }
                    GestionDatosScreen(viewModel<TareasViewModel>())
                } else {
                    Column(
                        Modifier.verticalScroll(rememberScrollState()).padding(24.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text("La base de datos está dañada", style = MaterialTheme.typography.headlineSmall,
                            color = MaterialTheme.colorScheme.error)
                        Text("No se ha borrado nada. El fichero sigue en su sitio" +
                            if (danada.copia != null) " y hay una copia en:" else ", pero no se ha podido copiar.")
                        danada.copia?.let { Text(it.absolutePath, style = MaterialTheme.typography.bodySmall) }
                        Text("Para recuperar los datos: pulsa «Ir a Copias de Seguridad», toca una copia " +
                            "y elige «Restaurar todo».")
                        Button(onClick = { restaurando = true }, modifier = Modifier.fillMaxWidth()) {
                            Text("Ir a Copias de Seguridad")
                        }
                        TextButton(onClick = { abrirIgualmente = true }, modifier = Modifier.fillMaxWidth()) {
                            Text("Abrir la app sin restaurar (puede cerrarse)")
                        }
                    }
                }
            }
        }
    }
}

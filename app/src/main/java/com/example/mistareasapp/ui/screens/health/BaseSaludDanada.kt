package com.example.mistareasapp.ui.screens.health

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/** El aviso de «Ejercicio» con la base dañada. Con la base sana no hay botón ni confirmación. */
@Composable
fun BaseSaludDanada(danada: Boolean, error: String?, ocupado: Boolean, empezarDeCero: () -> Unit) {
    var confirmar by rememberSaveable { mutableStateOf(false) }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        if (danada) {
            Text(
                "La base de datos de ejercicio está dañada. No se ha borrado nada. " +
                    "Puedes restaurar una copia sana desde «Copias de Seguridad» → «Restaurar copia de ejercicio». " +
                    "Si no tienes ninguna, puedes empezar de cero. Tareas, hábitos y compra no se ven afectados.",
                color = MaterialTheme.colorScheme.error
            )
            OutlinedButton(
                onClick = { confirmar = true }, enabled = !ocupado, modifier = Modifier.fillMaxWidth()
            ) { Text("Empezar de cero") }
        }
    }

    if (danada && confirmar) {
        AlertDialog(
            onDismissRequest = { confirmar = false },
            title = { Text("¿Empezar de cero?") },
            text = {
                Column(
                    Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        "El ejercicio guardado en este móvil no se puede leer; se conservará una copia del " +
                            "fichero dañado."
                    )
                    Text(
                        "Se empieza con una base vacía y se vuelve a leer de Health Connect, que solo conserva " +
                            "aproximadamente el último mes; lo anterior no se recupera salvo desde una copia."
                    )
                    Text("Las etiquetas que pusiste en este móvil se pierden.")
                    Text("El envío a la nube quedará apagado.")
                }
            },
            confirmButton = {
                TextButton(onClick = { confirmar = false; empezarDeCero() }) { Text("Empezar de cero") }
            },
            dismissButton = { TextButton(onClick = { confirmar = false }) { Text("Cancelar") } }
        )
    }
}

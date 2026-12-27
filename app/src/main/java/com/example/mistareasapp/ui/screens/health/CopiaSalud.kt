package com.example.mistareasapp.ui.screens.health

import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.example.mistareasapp.core.backup.CopiasSalud
import com.example.mistareasapp.core.backup.nombreCopiaSalud
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val SIN_CIFRAR = "Contiene datos de salud y no va cifrada."

/**
 * Devuelve la acción «guardar además el ejercicio»: avisa de que no va cifrado y pide dónde
 * guardar un fichero aparte. Sin datos de ejercicio no hace nada.
 */
@Composable
fun rememberGuardarSalud(): () -> Unit {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var preguntar by rememberSaveable { mutableStateOf(false) }
    val elegir = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/octet-stream")
    ) { uri ->
        if (uri != null) scope.launch(Dispatchers.IO) {
            val error = CopiasSalud.exportar(context.applicationContext) {
                context.contentResolver.openOutputStream(uri)
            }
            withContext(Dispatchers.Main) {
                Toast.makeText(context, error ?: "Copia de ejercicio guardada", Toast.LENGTH_LONG).show()
            }
        }
    }
    if (preguntar) {
        AlertDialog(
            onDismissRequest = { preguntar = false },
            title = { Text("Guardar el ejercicio") },
            text = { Text("Los datos de ejercicio van en un archivo aparte. $SIN_CIFRAR") },
            confirmButton = {
                TextButton(onClick = { preguntar = false; elegir.launch(nombreCopiaSalud()) }) {
                    Text("Elegir dónde")
                }
            },
            dismissButton = { TextButton(onClick = { preguntar = false }) { Text("No guardar") } }
        )
    }
    return { if (CopiasSalud.hayDatos(context)) preguntar = true }
}

/** La tarjeta de «Copias de Seguridad». */
@Composable
fun SeccionCopiaSalud() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val guardar = rememberGuardarSalud()
    var aRestaurar by remember { mutableStateOf<android.net.Uri?>(null) }
    var resultado by remember { mutableStateOf<String?>(null) }
    val elegir = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { aRestaurar = it }

    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            Text("Ejercicio (datos de salud)", style = MaterialTheme.typography.titleMedium)
            Text(
                "Archivo aparte de tareas, hábitos y compra. $SIN_CIFRAR",
                style = MaterialTheme.typography.bodySmall,
                modifier = Modifier.padding(vertical = 4.dp)
            )
            Button(onClick = guardar, modifier = Modifier.fillMaxWidth()) { Text("Guardar copia de ejercicio…") }
            OutlinedButton(
                onClick = { elegir.launch(arrayOf("application/octet-stream", "application/x-sqlite3")) },
                modifier = Modifier.fillMaxWidth()
            ) { Text("Restaurar copia de ejercicio…") }
        }
    }

    aRestaurar?.let { uri ->
        AlertDialog(
            onDismissRequest = { aRestaurar = null },
            title = { Text("¿Restaurar el ejercicio?") },
            text = {
                Text(
                    "Los datos de ejercicio quedarán como en el archivo. Antes se guarda una copia de los " +
                        "actuales. Tareas, hábitos y compra no cambian."
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    aRestaurar = null
                    scope.launch(Dispatchers.IO) {
                        resultado = CopiasSalud.restaurar(context.applicationContext) {
                            context.contentResolver.openInputStream(uri)
                        }
                    }
                }) { Text("Restaurar") }
            },
            dismissButton = { TextButton(onClick = { aRestaurar = null }) { Text("Cancelar") } }
        )
    }
    resultado?.let {
        AlertDialog(
            onDismissRequest = { resultado = null },
            text = { Text(it) },
            confirmButton = { TextButton(onClick = { resultado = null }) { Text("Aceptar") } }
        )
    }
}

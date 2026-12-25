package com.example.mistareasapp.ui.screens.habits

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.mistareasapp.viewmodel.Habits.MigracionHabitosViewModel
import java.time.LocalDate

@Composable
fun DialogoCopiaNube(onCerrar: () -> Unit, vm: MigracionHabitosViewModel = viewModel()) {
    val estado by vm.estado.collectAsState()
    val ultimaSubida by vm.ultimaSubida.collectAsState(initial = null)
    val ultimaVerificacion by vm.ultimaVerificacion.collectAsState(initial = null)
    var confirmarSubida by remember { mutableStateOf(false) }
    val libre = estado.ocupado == null
    val guardar = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        uri?.let(vm::exportar)
    }

    AlertDialog(
        // Mientras hay un proceso en marcha no se puede cerrar
        onDismissRequest = { if (libre) onCerrar() },
        title = { Text("Copia y nube") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = { guardar.launch("habitos_copia_${LocalDate.now()}.json") },
                    enabled = libre, modifier = Modifier.fillMaxWidth()
                ) { Text("Exportar copia de seguridad de hábitos") }
                OutlinedButton(onClick = vm::comprobarSinSubir, enabled = libre, modifier = Modifier.fillMaxWidth()) {
                    Text("Comprobar sin subir")
                }
                Button(
                    onClick = { if (vm.copiaExportada) vm.subirALaNube() else confirmarSubida = true },
                    enabled = libre, modifier = Modifier.fillMaxWidth()
                ) { Text("Subir hábitos a la nube") }
                TextButton(onClick = vm::verificar, enabled = libre, modifier = Modifier.fillMaxWidth()) {
                    Text("Verificar sin subir")
                }

                estado.ocupado?.let { texto ->
                    Text(texto)
                    val progreso = estado.progreso
                    if (progreso != null) LinearProgressIndicator(progress = { progreso }, modifier = Modifier.fillMaxWidth())
                    else LinearProgressIndicator(Modifier.fillMaxWidth())
                }
                estado.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                estado.informe.forEach { Text(it, fontSize = 13.sp) }

                HorizontalDivider()
                Text("Última subida: ${ultimaSubida ?: "nunca"}", fontSize = 11.sp)
                Text("Última verificación: ${ultimaVerificacion ?: "nunca"}", fontSize = 11.sp)
            }
        },
        confirmButton = { TextButton(onClick = onCerrar, enabled = libre) { Text("Cerrar") } }
    )

    if (confirmarSubida) {
        AlertDialog(
            onDismissRequest = { confirmarSubida = false },
            title = { Text("¿Tienes una copia?") },
            text = { Text("En esta sesión no has exportado la copia de seguridad.") },
            confirmButton = {
                TextButton(onClick = { confirmarSubida = false; vm.subirALaNube() }) { Text("He guardado una copia") }
            },
            dismissButton = { TextButton(onClick = { confirmarSubida = false }) { Text("Cancelar") } }
        )
    }
}

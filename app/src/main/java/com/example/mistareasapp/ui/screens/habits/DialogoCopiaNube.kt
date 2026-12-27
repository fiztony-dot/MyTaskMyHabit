package com.example.mistareasapp.ui.screens.habits

import com.example.mistareasapp.core.backup.CopiaCompleta
import com.example.mistareasapp.data.habits.CopiaLocal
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
import com.example.mistareasapp.data.habits.migracion.TablaHabitos
import com.example.mistareasapp.ui.screens.health.rememberGuardarSalud
import com.example.mistareasapp.viewmodel.Habits.MigracionHabitosViewModel
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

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
                SeccionCopiasAutomaticas(vm, libre)
                HorizontalDivider()
                SeccionCopiasCompletas(vm, libre)
                SeccionSincronizacion(vm, activa = ultimaSubida != null)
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

/** Las copias que la app hace sola antes de reescribir el histórico. */
@Composable
private fun SeccionCopiasAutomaticas(vm: MigracionHabitosViewModel, libre: Boolean) {
    val copias by vm.copias.collectAsState()
    var verTodas by remember { mutableStateOf(false) }
    var aRestaurar by remember { mutableStateOf<CopiaLocal?>(null) }
    var aGuardar by remember { mutableStateOf<CopiaLocal?>(null) }
    val guardarSalud = rememberGuardarSalud()
    val guardar = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        val copia = aGuardar
        if (uri != null && copia != null) {
            vm.guardarFuera(copia, uri)
            guardarSalud()
        }
    }
    LaunchedEffect(Unit) { vm.cargarCopias() }
    val formato = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss")

    Text("Copias automáticas", style = MaterialTheme.typography.titleSmall)
    if (copias.isEmpty()) {
        Text("Todavía ninguna. Se hacen antes de editar el objetivo, cambiar pausas pasadas, borrar, restaurar o importar.", fontSize = 13.sp)
        return
    }
    (if (verTodas) copias else copias.take(3)).forEach { copia ->
        Text("${copia.creada.format(formato)} · ${copia.motivo.texto}", fontSize = 13.sp)
        Row {
            TextButton(onClick = { aRestaurar = copia }, enabled = libre) { Text("Restaurar") }
            TextButton(
                onClick = { aGuardar = copia; guardar.launch(copia.fichero.name) },
                enabled = libre
            ) { Text("Guardar fuera") }
        }
    }
    if (copias.size > 3) {
        TextButton(onClick = { verTodas = !verTodas }) {
            Text(if (verTodas) "Ver menos" else "Ver las ${copias.size}")
        }
    }

    aRestaurar?.let { copia ->
        AlertDialog(
            onDismissRequest = { aRestaurar = null },
            title = { Text("¿Restaurar esta copia?") },
            text = {
                Text(
                    "Los hábitos quedarán como el ${copia.creada.format(formato)}. Lo marcado o cambiado después se " +
                        "pierde en el móvil y, al sincronizar, también en la nube. Antes se guarda una copia de lo que hay."
                )
            },
            confirmButton = {
                TextButton(onClick = { aRestaurar = null; vm.restaurar(copia) }) { Text("Restaurar") }
            },
            dismissButton = { TextButton(onClick = { aRestaurar = null }) { Text("Cancelar") } }
        )
    }
}

/** Copias de la base entera hechas antes de importar un archivo. */
@Composable
private fun SeccionCopiasCompletas(vm: MigracionHabitosViewModel, libre: Boolean) {
    val copias by vm.copiasCompletas.collectAsState()
    var aRestaurar by remember { mutableStateOf<CopiaCompleta?>(null) }
    val formato = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss")

    if (copias.isNotEmpty()) {
        Text("Copias completas antes de importar", style = MaterialTheme.typography.titleSmall)
        copias.forEach { copia ->
            Text("${copia.creada.format(formato)} · tareas, hábitos y compra", fontSize = 13.sp)
            TextButton(onClick = { aRestaurar = copia }, enabled = libre) { Text("Restaurar") }
        }
        HorizontalDivider()
    }

    aRestaurar?.let { copia ->
        AlertDialog(
            onDismissRequest = { aRestaurar = null },
            title = { Text("¿Restaurar esta copia completa?") },
            text = {
                Text(
                    "Las tareas, los hábitos y la lista de la compra quedarán como el ${copia.creada.format(formato)}. " +
                        "Antes se guarda una copia de lo que hay. La app se reiniciará."
                )
            },
            confirmButton = {
                TextButton(onClick = { aRestaurar = null; vm.restaurarCompleta(copia) }) { Text("Restaurar") }
            },
            dismissButton = { TextButton(onClick = { aRestaurar = null }) { Text("Cancelar") } }
        )
    }
}

@Composable
private fun SeccionSincronizacion(vm: MigracionHabitosViewModel, activa: Boolean) {
    val sincro by vm.sincro.collectAsState()
    var confirmarBorrados by remember { mutableStateOf(false) }

    Text("Sincronización automática", style = MaterialTheme.typography.titleSmall)
    if (!activa) {
        Text("Se activa después de la primera subida.", fontSize = 13.sp)
        return
    }
    if (sincro.sesionCaducada) {
        Text(
            "Sesión caducada: cierra sesión y vuelve a entrar. Los cambios se guardan y se enviarán entonces.",
            color = MaterialTheme.colorScheme.error, fontSize = 13.sp
        )
    }
    Text("Operaciones pendientes: ${sincro.pendientes.size}", fontSize = 13.sp)
    val ultima = sincro.ultimaCorrecta?.let {
        Instant.parse(it).atZone(ZoneId.systemDefault()).format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss"))
    }
    Text("Última sincronización correcta: ${ultima ?: "todavía ninguna"}", fontSize = 13.sp)
    sincro.ultimoError?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 13.sp) }

    if (sincro.rechazadas.isNotEmpty()) {
        Text("Rechazadas: ${sincro.rechazadas.size}", color = MaterialTheme.colorScheme.error, fontSize = 13.sp)
        sincro.rechazadas.values.take(10).forEach { r ->
            val clave = r.operacion.clave.values.joinToString(" · ") { it.toString().trim('"') }
            val tabla = TablaHabitos.valueOf(r.operacion.tabla).etiqueta
            Text("• $tabla $clave: ${r.motivo}", fontSize = 12.sp)
        }
    }
    if (sincro.borradosRetenidos > 0) {
        Text(
            "Han desaparecido del móvil ${sincro.borradosRetenidos} filas (¿restauración o importación?). " +
                "No se han borrado de la nube.",
            color = MaterialTheme.colorScheme.error, fontSize = 13.sp
        )
        TextButton(onClick = { confirmarBorrados = true }) { Text("Borrarlas también en la nube") }
    }
    OutlinedButton(onClick = vm::sincronizarAhora, modifier = Modifier.fillMaxWidth()) { Text("Sincronizar ahora") }

    if (confirmarBorrados) {
        AlertDialog(
            onDismissRequest = { confirmarBorrados = false },
            title = { Text("¿Borrar en la nube?") },
            text = { Text("Se marcarán como borradas ${sincro.borradosRetenidos} filas en la nube.") },
            confirmButton = {
                TextButton(onClick = { confirmarBorrados = false; vm.aplicarBorradosRetenidos() }) { Text("Borrar") }
            },
            dismissButton = { TextButton(onClick = { confirmarBorrados = false }) { Text("Cancelar") } }
        )
    }
}

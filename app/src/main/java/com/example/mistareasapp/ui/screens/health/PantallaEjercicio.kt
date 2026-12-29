package com.example.mistareasapp.ui.screens.health

import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavController
import com.example.mistareasapp.core.health.Dato
import com.example.mistareasapp.core.health.ETIQUETAS
import com.example.mistareasapp.core.health.EstadoHealthConnect
import com.example.mistareasapp.core.health.PermisosSalud
import com.example.mistareasapp.core.health.estadoHealthConnect
import com.example.mistareasapp.core.health.formatoDistancia
import com.example.mistareasapp.core.health.formatoDuracion
import com.example.mistareasapp.core.health.formatoKcal
import com.example.mistareasapp.core.health.formatoNumero
import com.example.mistareasapp.core.health.formatoPulso
import com.example.mistareasapp.core.health.nombreTipoEjercicio
import com.example.mistareasapp.core.health.nombreTramo
import com.example.mistareasapp.core.health.objetivoValido
import com.example.mistareasapp.data.health.SegmentoEntidad
import com.example.mistareasapp.data.health.SesionEntidad
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

private val DIA = DateTimeFormatter.ofPattern("dd/MM/yyyy")
private val DIA_HORA = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PantallaEjercicio(
    navController: NavController,
    modifier: Modifier = Modifier,
    vm: EjercicioViewModel = viewModel()
) {
    Scaffold(
        modifier = modifier,
        topBar = {
            TopAppBar(
                title = { Text("Ejercicio") },
                // El hueco de la barra de estado ya lo deja quien contiene la pantalla
                windowInsets = WindowInsets(0),
                navigationIcon = {
                    IconButton(onClick = { navController.popBackStack() }) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Atrás")
                    }
                }
            )
        }
    ) { padding ->
        val context = LocalContext.current
        val vista by vm.vista.collectAsState()
        val estado by vm.estado.collectAsState()
        val envio by vm.envio.collectAsState()
        val verificacion by vm.verificacion.collectAsState()
        val verificando by vm.verificando.collectAsState()
        val errorDeCero by vm.errorDeCero.collectAsState()
        var disponibilidad by remember { mutableStateOf(estadoHealthConnect(context)) }
        var diagnostico by rememberSaveable { mutableStateOf(false) }
        var etiquetando by remember { mutableStateOf<SesionEntidad?>(null) }
        var editandoObjetivo by rememberSaveable { mutableStateOf(false) }

        // Al abrir y al volver de Health Connect se lee lo nuevo
        LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
            disponibilidad = estadoHealthConnect(context)
            vm.actualizar()
        }
        val pedir = rememberLauncherForActivityResult(
            PermissionController.createRequestPermissionResultContract()
        ) { vm.actualizar() }

        LazyColumn(
            modifier = Modifier.padding(padding).fillMaxWidth(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (vm.datosInventados) item {
                Text("Datos inventados (emulador)", color = MaterialTheme.colorScheme.error)
            } else item { AvisoHealthConnect(disponibilidad) }

            if (vista.danada || errorDeCero != null) item {
                BaseSaludDanada(vista.danada, errorDeCero, vista.leyendo, vm::empezarDeCero)
            }

            item {
                Titulo("Estado")
                val permisos = vista.permisos
                if (permisos != null) {
                    Text("Permisos de datos: ${permisos.datos.size} de ${Dato.values().size}")
                    Text("Historial: ${siNo(permisos.historial)} · Segundo plano: ${siNo(permisos.segundoPlano)}")
                }
                val ultima = estado.ultimaLecturaMs?.let {
                    Instant.ofEpochMilli(it).atZone(ZoneId.systemDefault()).format(DIA_HORA)
                }
                Text("Última lectura: ${ultima ?: "todavía ninguna"}")
                vm.lecturaAnteriorMs?.let {
                    val antes = Instant.ofEpochMilli(it).atZone(ZoneId.systemDefault()).format(DIA_HORA)
                    Text("Anterior a entrar aquí: $antes")
                }
                if (permisos != null && !permisos.segundoPlano && vm.puedeLeerEnSegundoPlano()) {
                    Text(
                        "Con la app cerrada no se lee: falta el permiso de lectura en segundo plano. " +
                            "Pulsa «Conceder permisos».",
                        color = MaterialTheme.colorScheme.error
                    )
                }
                Text("Datos desde: ${vista.datos.desde?.let { LocalDate.parse(it).format(DIA) } ?: "—"}")
                Text(
                    if (envio.activo) "Envío a la nube encendido: se guarda una copia para verla en la web."
                    else "Envío a la nube apagado: los datos están solo en este móvil."
                )
                estado.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                estado.aviso?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                if (vista.leyendo) LinearProgressIndicator(Modifier.fillMaxWidth().padding(top = 8.dp))
            }

            item {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (disponibilidad == EstadoHealthConnect.DISPONIBLE) {
                        Button(
                            onClick = {
                                val opcionales = buildSet {
                                    add(PermisosSalud.HISTORIAL)
                                    if (vm.puedeLeerEnSegundoPlano()) add(PermisosSalud.SEGUNDO_PLANO)
                                }
                                pedir.launch(PermisosSalud.DATOS.keys + opcionales)
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) { Text("Conceder permisos") }
                    }
                    OutlinedButton(
                        onClick = vm::actualizar, enabled = !vista.leyendo, modifier = Modifier.fillMaxWidth()
                    ) { Text("Actualizar") }
                    if (disponibilidad == EstadoHealthConnect.DISPONIBLE) {
                        OutlinedButton(
                            onClick = {
                                runCatching {
                                    context.startActivity(HealthConnectClient.getHealthConnectManageDataIntent(context))
                                }.onFailure {
                                    Toast.makeText(context, "No se ha podido abrir Health Connect", Toast.LENGTH_LONG)
                                        .show()
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) { Text("Abrir Health Connect") }
                    }
                }
            }

            item {
                Titulo("Nube")
                SeccionNube(
                    estado = envio,
                    hayServidor = vm.hayServidor,
                    verificacion = verificacion,
                    verificando = verificando,
                    activar = vm::activarEnvio,
                    enviarAhora = vm::enviarAhora,
                    verificar = vm::verificar
                )
            }

            item {
                Titulo("Pasos de hoy")
                val hoy = vista.datos.pasosHoy
                val objetivo = hoy?.objetivo ?: estado.objetivo
                val pasos = hoy?.pasos
                Text(
                    if (pasos == null) "Sin datos" else "${formatoNumero(pasos)} de ${formatoNumero(objetivo.toLong())}",
                    style = MaterialTheme.typography.headlineSmall
                )
                if (pasos != null) {
                    LinearProgressIndicator(
                        progress = { (pasos.toFloat() / objetivo).coerceIn(0f, 1f) },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
                Text("Objetivo para los días nuevos: ${formatoNumero(estado.objetivo.toLong())}")
                TextButton(onClick = { editandoObjetivo = true }) { Text("Cambiar objetivo") }

                Titulo("Frecuencia en reposo")
                val reposo = vista.datos.reposo
                Text(
                    if (reposo == null) "Sin datos"
                    else "${formatoPulso(reposo.bpm)} · ${LocalDate.parse(reposo.fecha).format(DIA)}"
                )
            }

            item {
                Titulo("Últimos 30 entrenamientos")
                if (vista.datos.sesiones.isEmpty()) Text("Todavía no hay ninguno.")
            }
            items(vista.datos.sesiones, key = { "${it.origen}|${it.inicioMs}" }) { sesion ->
                TarjetaSesion(
                    sesion = sesion,
                    etiqueta = vista.datos.etiquetas[sesion.origen to sesion.inicioMs],
                    tramos = { vm.tramos(sesion) },
                    etiquetar = { etiquetando = sesion }
                )
            }

            if (disponibilidad == EstadoHealthConnect.DISPONIBLE) item {
                HorizontalDivider()
                TextButton(onClick = { diagnostico = !diagnostico }) {
                    Text(if (diagnostico) "Ocultar diagnóstico" else "Mostrar diagnóstico")
                }
                if (diagnostico) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { DiagnosticoEjercicio() }
                }
            }
        }

        etiquetando?.let { sesion ->
            DialogoEtiqueta(
                actual = vista.datos.etiquetas[sesion.origen to sesion.inicioMs],
                guardar = { vm.etiquetar(sesion, it); etiquetando = null },
                cerrar = { etiquetando = null }
            )
        }
        if (editandoObjetivo) {
            DialogoObjetivo(
                actual = estado.objetivo,
                guardar = { vm.cambiarObjetivo(it); editandoObjetivo = false },
                cerrar = { editandoObjetivo = false }
            )
        }
    }
}

private fun siNo(valor: Boolean) = if (valor) "sí" else "no"

@Composable
private fun Titulo(texto: String) {
    HorizontalDivider()
    Text(
        texto,
        style = MaterialTheme.typography.titleMedium,
        color = MaterialTheme.colorScheme.primary,
        modifier = Modifier.padding(top = 8.dp).semantics { heading() }
    )
}

@Composable
private fun TarjetaSesion(
    sesion: SesionEntidad,
    etiqueta: String?,
    tramos: suspend () -> List<SegmentoEntidad>,
    etiquetar: () -> Unit
) {
    var abierta by rememberSaveable(sesion.origen, sesion.inicioMs) { mutableStateOf(false) }
    var lista by remember { mutableStateOf<List<SegmentoEntidad>>(emptyList()) }
    LaunchedEffect(abierta, sesion) { if (abierta) lista = tramos() }

    val inicio = Instant.ofEpochMilli(sesion.inicioMs)
        .atOffset(ZoneOffset.ofTotalSeconds(sesion.desfaseSeg)).format(DIA_HORA)

    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(
            Modifier
                .clickable(onClickLabel = if (abierta) "Ocultar detalle" else "Ver detalle") { abierta = !abierta }
                .padding(12.dp)
                .fillMaxWidth()
        ) {
            Text(nombreTipoEjercicio(sesion.tipo), style = MaterialTheme.typography.titleSmall)
            etiqueta?.let { Text("Etiqueta: $it", color = MaterialTheme.colorScheme.primary) }
            Text("$inicio · ${formatoDuracion(sesion.duracionSeg)}")
            Text(
                "Distancia ${formatoDistancia(sesion.distanciaM)} · ${formatoKcal(sesion.kcalActivas)} · " +
                    "Pulso medio ${formatoPulso(sesion.fcMedia)}",
                style = MaterialTheme.typography.bodySmall
            )
            if (abierta) {
                HorizontalDivider(Modifier.padding(vertical = 8.dp))
                Text("Tiempo activo: ${formatoDuracion(sesion.activoSeg)}")
                Text("Pulso máximo: ${formatoPulso(sesion.fcMaxima)}")
                Text("Calorías totales: ${formatoKcal(sesion.kcalTotales)}")
                sesion.titulo?.let { Text("Título: $it") }
                Text(
                    if (lista.isEmpty()) "Sin tramos" else "Tramos (${lista.size}):",
                    style = MaterialTheme.typography.titleSmall
                )
                lista.forEach {
                    Text(
                        "${it.indice + 1}. ${nombreTramo(it.tipo)} · ${formatoDuracion((it.finMs - it.inicioMs) / 1000)}",
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
            TextButton(onClick = etiquetar) { Text(if (etiqueta == null) "Poner etiqueta" else "Cambiar etiqueta") }
        }
    }
}

@Composable
private fun DialogoEtiqueta(actual: String?, guardar: (String?) -> Unit, cerrar: () -> Unit) {
    var texto by rememberSaveable { mutableStateOf(actual.orEmpty()) }
    AlertDialog(
        onDismissRequest = cerrar,
        title = { Text("Etiqueta") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                ETIQUETAS.forEach { opcion ->
                    Row(
                        Modifier.fillMaxWidth()
                            .selectable(selected = texto == opcion, role = Role.RadioButton) { texto = opcion }
                            .padding(vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        RadioButton(selected = texto == opcion, onClick = null)
                        Text(opcion, Modifier.padding(start = 12.dp))
                    }
                }
                OutlinedTextField(
                    value = texto,
                    onValueChange = { texto = it },
                    label = { Text("O escribe otra") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                if (actual != null) TextButton(onClick = { guardar(null) }) { Text("Quitar etiqueta") }
            }
        },
        confirmButton = { TextButton(onClick = { guardar(texto) }, enabled = texto.isNotBlank()) { Text("Guardar") } },
        dismissButton = { TextButton(onClick = cerrar) { Text("Cancelar") } }
    )
}

@Composable
private fun DialogoObjetivo(actual: Int, guardar: (Int) -> Unit, cerrar: () -> Unit) {
    var texto by rememberSaveable { mutableStateOf(actual.toString()) }
    val valor = objetivoValido(texto)
    AlertDialog(
        onDismissRequest = cerrar,
        title = { Text("Objetivo de pasos") },
        text = {
            OutlinedTextField(
                value = texto,
                onValueChange = { texto = it },
                label = { Text("Pasos al día") },
                supportingText = { Text("Entre 100 y 100.000. Los días ya guardados no cambian.") },
                isError = valor == null,
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number)
            )
        },
        confirmButton = {
            TextButton(onClick = { valor?.let(guardar) }, enabled = valor != null) { Text("Guardar") }
        },
        dismissButton = { TextButton(onClick = cerrar) { Text("Cancelar") } }
    )
}

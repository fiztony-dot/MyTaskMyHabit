package com.example.mistareasapp.ui.screens.health

import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.navigation.NavController
import com.example.mistareasapp.core.health.EstadoHealthConnect
import com.example.mistareasapp.core.health.Lectura
import com.example.mistareasapp.core.health.PermisosSalud
import com.example.mistareasapp.core.health.Recuento
import com.example.mistareasapp.core.health.ResultadoPrueba
import com.example.mistareasapp.core.health.estadoHealthConnect
import com.example.mistareasapp.core.health.leerPrueba
import com.example.mistareasapp.core.health.nombreTipoEjercicio
import java.time.format.DateTimeFormatter
import kotlinx.coroutines.CancellationException

private val DIA = DateTimeFormatter.ofPattern("dd/MM/yyyy")
private val DIA_HORA = DateTimeFormatter.ofPattern("dd/MM HH:mm")

/** Pantalla temporal de E1a. Nada de lo que muestra se guarda (ni siquiera al girar el móvil). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PantallaEjercicioPrueba(navController: NavController, modifier: Modifier = Modifier) {
    Scaffold(
        modifier = modifier,
        topBar = {
            TopAppBar(
                title = { Text("Ejercicio (prueba)") },
                navigationIcon = {
                    IconButton(onClick = { navController.popBackStack() }) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Atrás")
                    }
                }
            )
        }
    ) { padding ->
        Column(
            Modifier.padding(padding).fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Contenido()
        }
    }
}

@Composable
private fun Contenido() {
    val context = LocalContext.current
    var estado by remember { mutableStateOf(estadoHealthConnect(context)) }
    var vuelta by remember { mutableIntStateOf(0) }
    // Al volver de Health Connect o de Google Play se relee todo
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        estado = estadoHealthConnect(context)
        vuelta++
    }

    AvisoHealthConnect(estado)
    if (estado != EstadoHealthConnect.DISPONIBLE) return

    val client = remember { HealthConnectClient.getOrCreate(context) }
    var concedidos by remember { mutableStateOf<Set<String>?>(null) }
    var resultado by remember { mutableStateOf<ResultadoPrueba?>(null) }
    var leyendo by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var respuesta by remember { mutableStateOf<String?>(null) }

    val historialDisponible = remember(vuelta) {
        client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_HISTORY) ==
            HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
    }
    val segundoPlanoDisponible = remember(vuelta) {
        client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND) ==
            HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
    }

    val pedir = rememberLauncherForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) { dados ->
        respuesta = "El diálogo ha devuelto ${dados.size} permisos concedidos."
        vuelta++
    }

    LaunchedEffect(vuelta) {
        leyendo = true
        error = null
        try {
            val ahora = client.permissionController.getGrantedPermissions()
            concedidos = ahora
            resultado = leerPrueba(client, ahora)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = e.javaClass.simpleName
        }
        leyendo = false
    }

    Titulo("Permisos")
    Button(onClick = { pedir.launch(PermisosSalud.DATOS.keys) }) { Text("Conceder permisos") }
    val opcionales = buildSet {
        if (historialDisponible) add(PermisosSalud.HISTORIAL)
        if (segundoPlanoDisponible) add(PermisosSalud.SEGUNDO_PLANO)
    }
    OutlinedButton(onClick = { pedir.launch(opcionales) }, enabled = opcionales.isNotEmpty()) {
        Text("Conceder opcionales (historial y 2.º plano)")
    }
    respuesta?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
    Text(
        "Si no sale ningún diálogo, concédelos desde «Abrir Health Connect».",
        style = MaterialTheme.typography.bodySmall
    )
    concedidos?.let { dados ->
        PermisosSalud.DATOS.forEach { (permiso, nombre) -> Text("${marca(permiso in dados)} $nombre") }
        Text(
            "${marca(PermisosSalud.HISTORIAL in dados)} Historial (opcional) · " +
                if (historialDisponible) "disponible en este móvil" else "no disponible en este móvil"
        )
        Text(
            "${marca(PermisosSalud.SEGUNDO_PLANO in dados)} Segundo plano (opcional) · " +
                if (segundoPlanoDisponible) "disponible en este móvil" else "no disponible en este móvil"
        )
    }
    OutlinedButton(onClick = {
        runCatching { context.startActivity(HealthConnectClient.getHealthConnectManageDataIntent(context)) }
            .onFailure { Toast.makeText(context, "No se ha podido abrir Health Connect", Toast.LENGTH_LONG).show() }
    }) { Text("Abrir Health Connect") }
    OutlinedButton(onClick = { vuelta++ }, enabled = !leyendo) { Text("Volver a leer") }

    if (leyendo) LinearProgressIndicator(Modifier.fillMaxWidth())
    error?.let { Text("Error: $it", color = MaterialTheme.colorScheme.error) }
    resultado?.let { Resultados(it, PermisosSalud.HISTORIAL in concedidos.orEmpty()) }
}

@Composable
private fun Resultados(r: ResultadoPrueba, conHistorial: Boolean) {
    Titulo("Entrenamientos, últimos 30 días")
    Apartado(r.sesiones) { sesiones ->
        Text("Total: ${sesiones.size}")
        sesiones.groupBy { it.tipo }.forEach { (tipo, lista) ->
            Text("• ${nombreTipoEjercicio(tipo)} (tipo $tipo): ${lista.size}")
        }
        sesiones.forEach { s ->
            HorizontalDivider()
            Text("${s.inicio.format(DIA_HORA)} · ${nombreTipoEjercicio(s.tipo)} (${s.tipo}) · ${s.minutos} min")
            Text(
                "Distancia: ${siNo(s.hayDistancia)} · Pulso: ${siNo(s.hayPulso)} · " +
                    "Tramos: ${s.tramos} (pausas o descansos: ${s.pausas})"
            )
            Text(
                "Título: ${s.titulo ?: "sin título"} · Origen: ${s.origen}",
                style = MaterialTheme.typography.bodySmall
            )
        }
    }

    Titulo("Pasos por día, últimos 7 días (agregado)")
    Apartado(r.pasos) { dias ->
        dias.forEach { Text("${it.dia.format(DIA)}: ${it.pasos ?: "sin datos"}") }
        Text("Origen: ${origenes(dias.flatMap { it.origenes }.toSet())}", style = MaterialTheme.typography.bodySmall)
    }

    Titulo("Registros, últimos 7 días")
    Registro("Distancia", r.distancia)
    Registro("Frecuencia cardíaca", r.pulso)
    Registro("Frecuencia en reposo", r.reposo)

    Titulo("Dato más antiguo que se puede leer")
    if (!conHistorial) Text("Sin permiso de historial: solo se mira en los últimos 30 días.")
    if (r.masAntiguos.isEmpty()) Text("Sin datos.")
    r.masAntiguos.forEach {
        Text("${it.dato}: ${it.fecha.format(DIA)}")
        Text("Origen: ${it.origen}", style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun <T> Apartado(lectura: Lectura<T>, contenido: @Composable (T) -> Unit) {
    when (lectura) {
        is Lectura.Datos -> contenido(lectura.valor)
        Lectura.SinPermiso -> Text("Falta permiso.")
        is Lectura.Fallo -> Text("Error al leer: ${lectura.tipo}", color = MaterialTheme.colorScheme.error)
    }
}

@Composable
private fun Registro(nombre: String, lectura: Lectura<Recuento>) {
    Text(nombre, style = MaterialTheme.typography.titleSmall)
    Apartado(lectura) { r ->
        Text("${r.registros} registros" + (r.muestras?.let { " ($it muestras)" } ?: ""))
        Text("Origen: ${origenes(r.origenes)}", style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun Titulo(texto: String) {
    HorizontalDivider()
    Text(texto, style = MaterialTheme.typography.titleMedium)
}

private fun marca(si: Boolean) = if (si) "✓" else "✗"
private fun siNo(valor: Boolean?) = when (valor) { true -> "sí"; false -> "no"; null -> "sin comprobar" }
private fun origenes(paquetes: Set<String>) = if (paquetes.isEmpty()) "—" else paquetes.joinToString()

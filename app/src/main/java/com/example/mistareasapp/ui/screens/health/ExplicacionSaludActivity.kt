package com.example.mistareasapp.ui.screens.health

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.mistareasapp.core.health.estadoHealthConnect
import com.example.mistareasapp.ui.theme.MisTareasAppTheme

/** Explica para qué se piden los permisos de salud. La abre el propio Health Connect. */
class ExplicacionSaludActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val estado = estadoHealthConnect(this)
        setContent {
            MisTareasAppTheme {
                Surface(Modifier.fillMaxSize()) {
                    Column(
                        Modifier.safeDrawingPadding().verticalScroll(rememberScrollState()).padding(24.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text("Datos de salud y ejercicio", style = MaterialTheme.typography.headlineSmall)
                        AvisoHealthConnect(estado)
                        Apartado(
                            "Qué se lee",
                            "Entrenamientos y sus tramos, pasos, distancia, calorías, frecuencia cardíaca y " +
                                "frecuencia en reposo. Solo se lee: la app no escribe en Health Connect."
                        )
                        Apartado(
                            "Para qué",
                            "Para mostrarte tus entrenamientos y pasos y analizarlos."
                        )
                        Apartado(
                            "Dónde quedan",
                            "Los datos no salen del móvil, salvo por la sincronización propia de la app con tu " +
                                "nube. La versión de prueba actual no guarda ni envía nada: solo muestra " +
                                "recuentos en pantalla."
                        )
                        Apartado(
                            "Permisos opcionales",
                            "El historial permite leer datos de más de 30 días atrás y el segundo plano, leer " +
                                "con la app cerrada. La app funciona sin ellos. Puedes retirar cualquier " +
                                "permiso en Health Connect cuando quieras."
                        )
                        Button(onClick = ::finish) { Text("Cerrar") }
                    }
                }
            }
        }
    }
}

@androidx.compose.runtime.Composable
private fun Apartado(titulo: String, texto: String) {
    Column {
        Text(titulo, style = MaterialTheme.typography.titleMedium)
        Text(texto)
    }
}

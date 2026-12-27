package com.example.mistareasapp.ui.components.tasks

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext

@Composable
fun MiuiGuiaDialog(onDismiss: () -> Unit) {
    val context = LocalContext.current
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Configura los avisos en tu móvil") },
        text = {
            Text(
                "Para recibir avisos aunque la app esté cerrada necesitas activar el\n" +
                "inicio automático:\n\n" +
                "• Ajustes → Aplicaciones → Gestionar apps → MisTareas → Inicio automático ✓\n\n" +
                "• Desactiva también la optimización de batería para esta app."
            )
        },
        confirmButton = {
            Button(onClick = {
                abrirAjustesAutoStart(context)
                onDismiss()
            }) {
                Text("Abrir Ajustes")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Ahora no")
            }
        }
    )
}

private fun abrirAjustesAutoStart(context: Context) {
    val intentos = listOf(
        // MIUI AutoStart
        Intent().apply {
            component = ComponentName(
                "com.miui.securitycenter",
                "com.miui.permcenter.autostart.AutoStartManagementActivity"
            )
        },
        // MIUI alternativo
        Intent().apply {
            component = ComponentName(
                "com.miui.securitycenter",
                "com.miui.permcenter.MainActivity"
            )
        },
        // Fallback genérico
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = android.net.Uri.fromParts("package", context.packageName, null)
        }
    )
    for (intentoActual in intentos) {
        try {
            context.startActivity(intentoActual.apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) })
            return
        } catch (_: Exception) { }
    }
}

object MiuiPrefs {
    private const val PREFS = "app_prefs"
    private const val KEY_GUIA_MOSTRADA = "miui_guia_mostrada"

    fun esMiui(): Boolean =
        Build.MANUFACTURER.equals("Xiaomi", ignoreCase = true) ||
        Build.BRAND.lowercase() in setOf("xiaomi", "redmi", "poco")

    fun yaSeHaMostrado(context: Context): Boolean =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getBoolean(KEY_GUIA_MOSTRADA, false)

    fun marcarMostrado(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putBoolean(KEY_GUIA_MOSTRADA, true).apply()
    }
}

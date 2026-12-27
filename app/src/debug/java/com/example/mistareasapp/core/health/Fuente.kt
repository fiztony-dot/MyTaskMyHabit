package com.example.mistareasapp.core.health

import android.content.Context
import android.os.Build
import java.io.File

/**
 * Datos inventados para probar sin reloj. Solo en la versión de desarrollo, solo en un emulador y
 * solo si existe el fichero `fuente_falsa` en la carpeta privada de la app.
 */
fun fuenteFalsaActiva(context: Context): Boolean =
    Build.HARDWARE in setOf("ranchu", "goldfish") && File(context.filesDir, "fuente_falsa").exists()

fun fuenteSalud(context: Context): FuenteSalud? =
    if (fuenteFalsaActiva(context)) FuenteSaludFalsa.deMuestra() else fuenteHealthConnect(context)

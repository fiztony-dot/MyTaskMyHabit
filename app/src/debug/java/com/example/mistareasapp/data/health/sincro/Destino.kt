package com.example.mistareasapp.data.health.sincro

import android.content.Context
import android.os.Build
import com.example.mistareasapp.core.network.ApiClient
import java.io.File

private val SERVIDOR_LOCAL = Regex("""http://(10\.0\.2\.2|localhost|127\.0\.0\.1):\d{1,5}""")

/**
 * En un emulador la versión de desarrollo nunca envía a la API real: solo al servidor falso local
 * que diga el fichero `nube_falsa` de la carpeta privada de la app, y si no lo hay, a ninguno.
 */
fun urlNube(context: Context): String? {
    if (Build.HARDWARE !in setOf("ranchu", "goldfish")) return ApiClient.BASE_URL
    val fichero = File(context.filesDir, "nube_falsa")
    if (!fichero.exists()) return null
    return fichero.readText().trim().takeIf { SERVIDOR_LOCAL.matches(it) }
}

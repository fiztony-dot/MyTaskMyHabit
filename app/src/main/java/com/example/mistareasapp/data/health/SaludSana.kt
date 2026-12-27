package com.example.mistareasapp.data.health

import android.content.Context
import com.example.mistareasapp.data.baseDanadaPendiente
import com.example.mistareasapp.data.pasaIntegridad
import com.example.mistareasapp.data.registrarBaseDanada

/** Si `salud_db` se puede abrir. Una base dañada se conserva, se copia y se deja sin tocar. */
fun saludSana(context: Context): Boolean {
    if (baseDanadaPendiente(context, NOMBRE_BASE_SALUD) != null) return false
    val fichero = context.getDatabasePath(NOMBRE_BASE_SALUD)
    if (!fichero.exists() || fichero.length() == 0L) return true
    // Que esté ocupada no es un daño
    val sana = runCatching { pasaIntegridad(fichero) }.getOrDefault(true)
    if (!sana) registrarBaseDanada(context, NOMBRE_BASE_SALUD)
    return sana
}

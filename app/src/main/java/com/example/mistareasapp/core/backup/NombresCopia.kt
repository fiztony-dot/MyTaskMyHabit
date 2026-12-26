package com.example.mistareasapp.core.backup

import java.io.File
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

private val SEGUNDO = DateTimeFormatter.ofPattern("yyyy-MM-dd_HH-mm-ss")

/**
 * Crea, vacío, un fichero que no existía: `base.ext` y, si ya está, `base_2.ext`, `base_3.ext`…
 * Ninguna copia sobrescribe a otra.
 */
fun reservarFichero(carpeta: File, base: String, extension: String): File {
    var intento = 1
    while (true) {
        val sufijo = if (intento == 1) "" else "_$intento"
        val fichero = File(carpeta, "$base$sufijo.$extension")
        if (fichero.createNewFile()) return fichero
        intento++
    }
}

/** Copia la base de datos a un fichero nuevo de [carpeta], fechado hasta el segundo. */
fun copiarBaseSinSobrescribir(origen: File, carpeta: File, momento: LocalDateTime = LocalDateTime.now()): File {
    val destino = reservarFichero(carpeta, "backup_${momento.format(SEGUNDO)}", "db")
    try {
        origen.inputStream().use { entrada -> destino.outputStream().use { entrada.copyTo(it) } }
    } catch (e: Exception) {
        destino.delete()
        throw e
    }
    return destino
}

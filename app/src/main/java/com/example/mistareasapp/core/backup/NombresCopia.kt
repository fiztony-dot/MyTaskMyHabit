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

const val ETIQUETA_IMPORTAR = "antes-de-importar"
private const val MAXIMO_AUTOMATICAS = 7
private const val MAXIMO_ANTES_DE_IMPORTAR = 10
private val ANTES_DE_IMPORTAR = Regex("backup_(\\d{4}-\\d{2}-\\d{2}_\\d{2}-\\d{2}-\\d{2})_$ETIQUETA_IMPORTAR(?:_(\\d+))?\\.db")

/** Copia la base de datos a un fichero nuevo de [carpeta], fechado hasta el segundo. */
fun copiarBaseSinSobrescribir(
    origen: File,
    carpeta: File,
    momento: LocalDateTime = LocalDateTime.now(),
    etiqueta: String? = null
): File {
    val sufijo = if (etiqueta == null) "" else "_$etiqueta"
    val destino = reservarFichero(carpeta, "backup_${momento.format(SEGUNDO)}$sufijo", "db")
    try {
        origen.inputStream().use { entrada -> destino.outputStream().use { entrada.copyTo(it) } }
    } catch (e: Exception) {
        destino.delete()
        throw e
    }
    return destino
}

data class CopiaCompleta(val fichero: File, val creada: LocalDateTime)

/** Las copias de la base entera hechas antes de importar, la más reciente primero. */
fun copiasAntesDeImportar(carpeta: File): List<CopiaCompleta> = carpeta.listFiles().orEmpty()
    .mapNotNull { fichero ->
        val (marca, sufijo) = ANTES_DE_IMPORTAR.matchEntire(fichero.name)?.destructured ?: return@mapNotNull null
        CopiaCompleta(fichero, LocalDateTime.parse(marca, SEGUNDO)) to (sufijo.toIntOrNull() ?: 1)
    }
    .sortedWith(compareByDescending<Pair<CopiaCompleta, Int>> { it.first.creada }.thenByDescending { it.second })
    .map { it.first }

/**
 * Las copias que se pueden borrar: se quedan las 7 más recientes y, aparte, las 10 últimas hechas antes
 * de importar, para que las diarias no se las lleven.
 */
fun copiasSobrantes(carpeta: File): List<File> {
    val antesDeImportar = copiasAntesDeImportar(carpeta).map { it.fichero }
    val resto = carpeta.listFiles().orEmpty()
        .filter { it.name.startsWith("backup_") && it.name.endsWith(".db") && !ANTES_DE_IMPORTAR.matches(it.name) }
        .sortedByDescending { it.lastModified() }
    return resto.drop(MAXIMO_AUTOMATICAS) + antesDeImportar.drop(MAXIMO_ANTES_DE_IMPORTAR)
}

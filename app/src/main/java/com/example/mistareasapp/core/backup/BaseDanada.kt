package com.example.mistareasapp.core.backup

import java.io.File
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

private val MARCA_DE_HORA = DateTimeFormatter.ofPattern("yyyy-MM-dd_HH-mm-ss")

/** [copia] es null si no se pudo copiar: el original sigue en su sitio. */
data class BaseDanada(val copia: File?)

private fun marca(estado: File, nombreBase: String) = File(estado, "base_danada_$nombreBase")

fun baseDanada(estado: File, nombreBase: String): BaseDanada? {
    val marca = marca(estado, nombreBase)
    if (!marca.exists()) return null
    val ruta = marca.readText()
    return BaseDanada(if (ruta.isEmpty()) null else File(ruta))
}

/**
 * Guarda en [copias] una copia de [base] (y de su diario), sin tocar el original ni sobrescribir nada,
 * y deja la marca para avisar. Mientras la marca y su copia sigan ahí no se vuelve a copiar.
 */
fun conservarDanada(base: File, estado: File, copias: File, momento: LocalDateTime = LocalDateTime.now()) {
    if (baseDanada(estado, base.name)?.copia?.exists() == true) return
    val copia = runCatching {
        copias.mkdirs()
        val destino = reservarFichero(copias, "danada_${base.name}_${momento.format(MARCA_DE_HORA)}", "db")
        try {
            base.copyTo(destino, overwrite = true) // [destino] es el hueco vacío recién reservado
            val diario = File(base.path + "-journal")
            if (diario.length() > 0) diario.copyTo(File(destino.path + "-journal"))
        } catch (e: Exception) {
            destino.delete()
            throw e
        }
        destino
    }.getOrNull()
    estado.mkdirs()
    marca(estado, base.name).writeText(copia?.absolutePath.orEmpty())
}

fun olvidarDanada(estado: File, nombreBase: String) {
    marca(estado, nombreBase).delete()
}

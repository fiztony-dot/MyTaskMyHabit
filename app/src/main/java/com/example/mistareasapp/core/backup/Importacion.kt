package com.example.mistareasapp.core.backup

import java.io.File
import java.io.InputStream
import java.nio.file.Files
import java.nio.file.StandardCopyOption

enum class ResultadoImportacion {
    IMPORTADA,
    /** El archivo no vale: no se ha hecho copia ni se ha cambiado nada. */
    RECHAZADA,
    /** No se pudo hacer la copia previa: no se ha cambiado nada. */
    SIN_COPIA,
    /** La copia previa se hizo, pero el archivo no se pudo importar. */
    ERROR
}

private val CABECERA_SQLITE = "SQLite format 3\u0000".toByteArray(Charsets.US_ASCII)

/** Primero [validar]; [sustituir] solo se ejecuta si además [copiaPrevia] devuelve un fichero. */
fun importarConCopia(validar: () -> String?, copiaPrevia: () -> File?, sustituir: () -> Unit): ResultadoImportacion {
    if (validar() != null) return ResultadoImportacion.RECHAZADA
    if (copiaPrevia() == null) return ResultadoImportacion.SIN_COPIA
    return try {
        sustituir()
        ResultadoImportacion.IMPORTADA
    } catch (e: Exception) {
        ResultadoImportacion.ERROR
    }
}

/**
 * Sustituye la base [destino] por lo que entregue [abrirOrigen]. Se escribe primero aparte: si no se
 * puede leer entero o no es una base SQLite, la actual queda como estaba.
 */
fun sustituirBase(destino: File, abrirOrigen: () -> InputStream?) {
    val temporal = File(destino.path + ".importando")
    try {
        val origen = checkNotNull(abrirOrigen()) { "No se pudo abrir el archivo" }
        origen.use { entrada -> temporal.outputStream().use { entrada.copyTo(it) } }
        check(esBaseSqlite(temporal)) { "El archivo no es una base de datos" }
        listOf("-wal", "-shm", "-journal").forEach { File(destino.path + it).delete() }
        Files.move(temporal.toPath(), destino.toPath(), StandardCopyOption.REPLACE_EXISTING)
    } finally {
        temporal.delete()
    }
}

internal fun esBaseSqlite(fichero: File): Boolean = fichero.inputStream().use { entrada ->
    val cabecera = ByteArray(CABECERA_SQLITE.size)
    entrada.read(cabecera) == cabecera.size && cabecera.contentEquals(CABECERA_SQLITE)
}

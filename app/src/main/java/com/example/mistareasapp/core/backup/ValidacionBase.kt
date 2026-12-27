package com.example.mistareasapp.core.backup

import java.io.File

/** Lo que se lee de una base abierta en solo lectura. */
data class DatosBase(val integra: Boolean, val version: Int, val tablas: Set<String>)

/** Las tablas del esquema actual. Las antiguas de tareas solo existen en instalaciones actualizadas. */
val TABLAS_ESPERADAS = setOf(
    "habitos", "habitos_categorias", "habitos_historial", "habitos_tareas_especificas",
    "tareas_habito_historial", "habitos_versiones", "habitos_pausas",
    "lista_lugares", "lista_categorias_producto", "lista_productos", "lista_items"
)

private const val NO_ES_BASE = "El archivo no es una base de datos SQLite válida."

/**
 * Por qué no se puede importar ni restaurar [fichero], o null si vale. [inspeccionar] lo abre sin
 * modificarlo y puede lanzar una excepción si no se deja leer.
 */
fun motivoDeRechazo(fichero: File, versionEsperada: Int, inspeccionar: (File) -> DatosBase): String? =
    motivoDeRechazo(fichero, versionEsperada, TABLAS_ESPERADAS, inspeccionar)

/** Lo mismo para una base con otras tablas. */
fun motivoDeRechazo(
    fichero: File,
    versionEsperada: Int,
    tablasEsperadas: Set<String>,
    inspeccionar: (File) -> DatosBase
): String? {
    if (!esBaseSqlite(fichero)) return NO_ES_BASE
    val datos = try {
        inspeccionar(fichero)
    } catch (e: Exception) {
        return "El archivo está dañado y no se puede leer."
    }
    val faltan = tablasEsperadas - datos.tablas
    return when {
        !datos.integra -> "El archivo está dañado: no pasa la comprobación de integridad."
        datos.version != versionEsperada ->
            "El archivo es de la versión ${datos.version} de la base y la app necesita la $versionEsperada."
        faltan.isNotEmpty() -> "Al archivo le faltan tablas: ${faltan.sorted().joinToString()}."
        else -> null
    }
}

package com.example.mistareasapp.data.habits.sincro

import com.example.mistareasapp.data.habits.migracion.Preparacion
import com.example.mistareasapp.data.habits.migracion.TablaHabitos
import java.security.MessageDigest
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** Cambio pendiente de subir. [clave] es la que identifica la fila en el servidor. */
@Serializable
data class Pendiente(
    val tabla: String,
    val clave: JsonObject,
    /** Id de la fila en Room; null si ya se borró. */
    val idLocal: Long? = null,
    val borrar: Boolean,
    /** Hora de la acción en el móvil. */
    val clienteEn: String
)

@Serializable
data class Rechazada(val operacion: Pendiente, val motivo: String, val huella: String?)

@Serializable
data class EstadoSincro(
    /** Huella de cada fila tal como se dio por encolada: clave → huella. */
    val huellas: Map<String, String> = emptyMap(),
    val iniciado: Boolean = false,
    val reconciliado: Boolean = false,
    /** Como mucho una operación por fila: la última. */
    val pendientes: Map<String, Pendiente> = emptyMap(),
    val rechazadas: Map<String, Rechazada> = emptyMap(),
    /** Borrados masivos que esperan confirmación del usuario. */
    val borradosRetenidos: Int = 0,
    val sesionCaducada: Boolean = false,
    val ultimaCorrecta: String? = null,
    val ultimoError: String? = null
)

/** Campos que identifican una fila en el servidor. */
val TablaHabitos.claveApi: List<String>
    get() = when (this) {
        TablaHabitos.VERSIONES -> listOf("habito_id", "fecha_inicio")
        TablaHabitos.REGISTROS -> listOf("habito_id", "fecha")
        TablaHabitos.TAREAS_REGISTROS -> listOf("tarea_id", "fecha")
        else -> listOf("id")
    }

fun claveTexto(tabla: TablaHabitos, datos: JsonObject): String =
    (listOf(tabla.name) + tabla.claveApi.map { (datos.getValue(it) as JsonPrimitive).content }).joinToString("|")

fun tablaDe(clave: String): TablaHabitos = TablaHabitos.valueOf(clave.substringBefore('|'))

private fun claveJson(clave: String): JsonObject {
    val tabla = tablaDe(clave)
    val valores = clave.split('|').drop(1)
    return JsonObject(tabla.claveApi.zip(valores).associate { (campo, valor) ->
        campo to if (campo.startsWith("fecha")) JsonPrimitive(valor) else JsonPrimitive(valor.toLong())
    })
}

/** Filas que deberían estar en el servidor, por clave. Reutiliza el mapeo de H3a. */
fun filasActuales(preparacion: Preparacion): Map<String, JsonObject> =
    preparacion.tablas.flatMap { t -> t.filas.map { claveTexto(t.tabla, it) to it } }.toMap()

/**
 * Forma común de una fila del móvil y la misma fila leída del servidor, que devuelve
 * las horas con segundos, los tramos como JSON y los números con otro formato.
 */
private fun canonico(valor: JsonElement, campo: String): String = when (valor) {
    is JsonNull -> "null"
    is JsonObject -> valor.entries.sortedBy { it.key }.joinToString(",", "{", "}") { "${it.key}:${canonico(it.value, it.key)}" }
    is JsonArray -> valor.joinToString(",", "[", "]") { canonico(it, campo) }
    is JsonPrimitive -> when {
        valor.isString && campo == "tramos_limite" ->
            runCatching { canonico(Json.parseToJsonElement(valor.content), "") }.getOrDefault(valor.content)
        valor.isString && campo.startsWith("hora") ->
            valor.content.substringBefore('.').let { if (it.length == 5) "$it:00" else it }
        valor.isString -> JsonPrimitive(valor.content).toString()
        else -> valor.content.toDoubleOrNull()?.toString() ?: valor.content
    }
}

fun huella(datos: JsonObject): String =
    MessageDigest.getInstance("SHA-256").digest(canonico(datos, "").toByteArray())
        .take(10).joinToString("") { "%02x".format(it) }

private fun idLocal(datos: JsonObject): Long? =
    ((datos["id_local"] ?: datos["id"]) as? JsonPrimitive)?.content?.toLongOrNull()

/**
 * Anota lo que ha cambiado desde la última vez. Una operación nueva sobre una fila sustituye
 * a la anterior: el borrado gana a un guardado y un guardado posterior gana al borrado.
 *
 * Si desaparecen todos los hábitos, o más de la mitad de las filas, los borrados se retienen
 * hasta que el usuario los confirme ([permitirMasivo]).
 */
fun detectar(
    estado: EstadoSincro,
    actual: Map<String, JsonObject>,
    ahora: String,
    permitirMasivo: Boolean = false
): EstadoSincro {
    val huellas = LinkedHashMap(estado.huellas)
    val pendientes = LinkedHashMap(estado.pendientes)
    val rechazadas = LinkedHashMap(estado.rechazadas)

    actual.forEach { (clave, datos) ->
        val nueva = huella(datos)
        if (huellas[clave] != nueva) {
            huellas[clave] = nueva
            pendientes[clave] = Pendiente(tablaDe(clave).name, claveJson(clave), idLocal(datos), false, ahora)
            rechazadas.remove(clave)
        }
    }

    val desaparecidas = huellas.keys.filter { it !in actual }
    val habito = "${TablaHabitos.HABITOS.name}|"
    val sinHabitos = actual.keys.none { it.startsWith(habito) } && desaparecidas.any { it.startsWith(habito) }
    val masivo = sinHabitos || (desaparecidas.size > 50 && desaparecidas.size * 2 > huellas.size)
    val retener = masivo && !permitirMasivo
    if (retener) {
        // Lo que ya no existe no se puede guardar; queda contado en borradosRetenidos
        desaparecidas.forEach { if (pendientes[it]?.borrar == false) pendientes.remove(it) }
    } else {
        desaparecidas.forEach { clave ->
            huellas.remove(clave)
            rechazadas.remove(clave)
            pendientes[clave] = Pendiente(tablaDe(clave).name, claveJson(clave), null, true, ahora)
        }
    }
    return estado.copy(
        huellas = huellas, pendientes = pendientes, rechazadas = rechazadas,
        borradosRetenidos = if (retener) desaparecidas.size else 0
    )
}

/**
 * Compara fila a fila con lo leído del servidor y encola solo las que difieren:
 * es [detectar] tomando como punto de partida lo que hay en la nube.
 */
fun reconciliar(
    estado: EstadoSincro,
    actual: Map<String, JsonObject>,
    servidor: Map<TablaHabitos, List<JsonObject>>,
    ahora: String
): EstadoSincro {
    val enNube = LinkedHashMap<String, String>()
    servidor.forEach { (tabla, filas) -> filas.forEach { enNube[claveTexto(tabla, it)] = huella(it) } }
    // Lo ya rechazado no se reintenta mientras la fila no cambie
    estado.rechazadas.forEach { (clave, r) ->
        if (r.huella != null && actual[clave]?.let(::huella) == r.huella) enNube[clave] = r.huella
    }
    return detectar(estado.copy(huellas = enNube, iniciado = true), actual, ahora).copy(reconciliado = true)
}

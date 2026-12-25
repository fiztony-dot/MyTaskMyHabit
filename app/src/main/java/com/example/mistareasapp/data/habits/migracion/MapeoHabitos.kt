package com.example.mistareasapp.data.habits.migracion

import java.time.LocalDate
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** Fila de Room tal como está en SQLite: nombre de columna → Long, Double, String o null. */
typealias Fila = Map<String, Any?>

/** Contenido de las 7 tablas de hábitos, por nombre de tabla de Room. */
typealias DatosLocales = Map<String, List<Fila>>

private enum class Tipo { ENTERO, REAL, TEXTO, LOGICO, FECHA }

private class Campo(val api: String, val columna: String, val tipo: Tipo)

private fun entero(api: String, columna: String = api) = Campo(api, columna, Tipo.ENTERO)
private fun real(api: String, columna: String = api) = Campo(api, columna, Tipo.REAL)
private fun texto(api: String, columna: String = api) = Campo(api, columna, Tipo.TEXTO)
private fun logico(api: String, columna: String = api) = Campo(api, columna, Tipo.LOGICO)
private fun fecha(api: String, columna: String = api) = Campo(api, columna, Tipo.FECHA)

private val definicion = listOf(
    texto("frecuencia"), texto("tipo_objetivo", "tipoObjetivo"), entero("veces_por_dia", "vecesPorDia"),
    entero("objetivo_valor", "objetivoValor"), texto("unidad"),
    logico("es_compuesto_por_tareas", "esCompuestoPorTareas"),
    entero("minimo_tareas_cumplimiento", "minimoTareasCumplimiento"),
    entero("objetivo_porcentaje_dias", "objetivoPorcentajeDias"),
    logico("puede_superar_100", "puedeSuperar100"), texto("dias_semana", "diasSemana"),
    texto("tipo_medicion", "tipoMedicion"), real("limite_maximo", "limiteMaximo"),
    texto("tramos_limite", "tramosLimite")
)

/**
 * Las 7 tablas. El orden del enum es el de envío: padres antes que hijos.
 * [unicoPor] son las columnas de Room de las que solo puede haber una fila en el servidor.
 */
enum class TablaHabitos(
    val local: String,
    val remota: String,
    val etiqueta: String,
    private val campos: List<Any>,
    val unicoPor: List<String> = listOf("id")
) {
    CATEGORIAS(
        "habitos_categorias", "habitos_categorias", "Categorías",
        listOf(entero("id"), texto("nombre"), texto("icono"), texto("color"), entero("orden"))
    ),
    HABITOS(
        "habitos", "habitos", "Hábitos",
        listOf(
            entero("id"), texto("nombre"), texto("descripcion"), entero("categoria_id", "categoriaId"),
            fecha("fecha_inicio", "fechaInicio"), definicion,
            texto("criterio_cumplimiento_tareas", "criterioCumplimientoTareas"),
            entero("objetivo_racha_semanas", "objetivoRachaSemanas"),
            logico("recordatorios_activos", "recordatoriosActivos"),
            texto("hora_recordatorio", "horaRecordatorio"), logico("alerta_activada"), texto("hora_alerta"),
            texto("icono"), texto("color_hex", "colorHex"), logico("activo"),
            fecha("fecha_modificacion", "fechaModificacion"), logico("pausado"),
            fecha("fecha_inicio_pausa", "fechaInicioPausa"), fecha("fecha_fin_pausa", "fechaFinPausa"),
            entero("dificultad"), logico("ube_activo", "ubeActivo"), entero("orden"), logico("archivado")
        )
    ),
    TAREAS(
        "habitos_tareas_especificas", "habitos_tareas", "Tareas de hábito",
        listOf(entero("id"), entero("habito_id", "habitoId"), texto("nombre"), texto("descripcion"), logico("completada"))
    ),
    VERSIONES(
        "habitos_versiones", "habitos_versiones", "Versiones",
        listOf(entero("habito_id", "habitoId"), fecha("fecha_inicio", "fechaInicio"), definicion, entero("id_local", "id")),
        listOf("habitoId", "fechaInicio")
    ),
    PAUSAS(
        "habitos_pausas", "habitos_pausas", "Pausas",
        listOf(entero("id"), entero("habito_id", "habitoId"), fecha("fecha_inicio", "fechaInicio"), fecha("fecha_fin", "fechaFin"))
    ),
    REGISTROS(
        "habitos_historial", "habitos_registros", "Registros",
        listOf(
            entero("habito_id", "habitoId"), fecha("fecha"), entero("valor_progreso", "valorProgreso"),
            logico("completado"), real("valor_decimal", "valorProgresoDecimal"), entero("id_local", "id")
        ),
        listOf("habitoId", "fecha")
    ),
    TAREAS_REGISTROS(
        "tareas_habito_historial", "habitos_tareas_registros", "Registros de tareas",
        listOf(
            entero("tarea_id", "tareaId"), fecha("fecha"), entero("habito_id", "habitoId"),
            logico("completada"), entero("id_local", "id")
        ),
        listOf("tareaId", "fecha")
    );

    /** Convierte una fila de Room al objeto `datos` de la API. */
    fun aApi(fila: Fila): JsonObject {
        val datos = LinkedHashMap<String, JsonElement>()
        campos.flatMap { if (it is List<*>) it else listOf(it) }.forEach {
            val campo = it as Campo
            datos[campo.api] = convertir(campo, fila[campo.columna])
        }
        return JsonObject(datos)
    }

    private fun convertir(campo: Campo, valor: Any?): JsonElement = when {
        valor == null -> JsonNull
        campo.tipo == Tipo.ENTERO -> JsonPrimitive((valor as Number).toLong())
        campo.tipo == Tipo.REAL -> JsonPrimitive((valor as Number).toDouble())
        campo.tipo == Tipo.LOGICO -> JsonPrimitive((valor as Number).toLong() != 0L)
        campo.tipo == Tipo.FECHA -> JsonPrimitive(LocalDate.ofEpochDay((valor as Number).toLong()).toString())
        campo.api == "dias_semana" -> (valor as String).split(",").mapNotNull { it.trim().toIntOrNull() }
            .joinToString(",").let { if (it.isEmpty()) JsonNull else JsonPrimitive(it) }
        campo.api == "tramos_limite" && (valor as String).isBlank() -> JsonNull
        else -> JsonPrimitive(valor.toString())
    }
}

class TablaPreparada(
    val tabla: TablaHabitos,
    val enLocal: Int,
    /** Filas descartadas por haber otra del mismo día con id mayor. */
    val reducidas: Int,
    /** Filas de un hábito que ya no existe: el servidor no puede guardarlas. */
    val huerfanas: Int,
    val filas: List<JsonObject>
)

class Preparacion(val tablas: List<TablaPreparada>, val habitosSinVersionInicial: Int) {
    val total: Int get() = tablas.sumOf { it.filas.size }
    fun de(tabla: TablaHabitos) = tablas.first { it.tabla == tabla }
}

/** Calcula lo que se enviaría, sin modificar nada. */
fun preparar(datos: DatosLocales): Preparacion {
    fun Fila.num(columna: String) = (this[columna] as? Number)?.toLong()
    val habitos = datos[TablaHabitos.HABITOS.local].orEmpty()
    val ids = habitos.mapNotNull { it.num("id") }.toSet()

    val tablas = TablaHabitos.entries.map { tabla ->
        val todas = datos[tabla.local].orEmpty()
        val conPadre = if (tabla == TablaHabitos.CATEGORIAS || tabla == TablaHabitos.HABITOS) todas
        else todas.filter { it.num("habitoId") in ids }
        // Igual que la app: entre dos filas del mismo día manda la de id más alto
        val unicas = conPadre.groupBy { fila -> tabla.unicoPor.map { fila[it] } }
            .values.map { grupo -> grupo.maxBy { it.num("id") ?: 0L } }
            .sortedBy { it.num("id") }
        TablaPreparada(
            tabla, todas.size, conPadre.size - unicas.size, todas.size - conPadre.size, unicas.map(tabla::aApi)
        )
    }

    val versiones = datos[TablaHabitos.VERSIONES.local].orEmpty().groupBy { it.num("habitoId") }
    val sinInicial = habitos.count { habito ->
        val suyas = versiones[habito.num("id")] ?: return@count false
        val inicio = habito.num("fechaInicio") ?: return@count false
        suyas.none { (it.num("fechaInicio") ?: Long.MAX_VALUE) <= inicio }
    }
    return Preparacion(tablas, sinInicial)
}

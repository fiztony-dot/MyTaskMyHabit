package com.example.mistareasapp.data.habits

import java.time.LocalDate

/**
 * Versiones que hay que guardar al editar un hábito. Funciones puras.
 *
 * Un hábito creado desde la app no tiene ninguna versión. Si en su primera edición se guardara
 * solo la definición nueva, todos los periodos anteriores se medirían con ella (la versión más
 * antigua cubre lo que no cubre ninguna). Por eso antes se guarda la definición anterior, desde
 * la fecha de alta. Si el cambio entra en vigor el día del alta o antes, la anterior no llega a
 * regir ningún día y no se guarda.
 */
fun versionesAGuardar(
    anterior: Habito,
    nuevo: Habito,
    vigencia: LocalDate,
    existentes: List<HabitoVersion>
): List<HabitoVersion> {
    if (!anterior.tieneDefinicionDistintaA(nuevo)) return emptyList()
    val inicial = anterior.toVersion(anterior.fechaInicio)
        .takeIf { existentes.isEmpty() && vigencia.isAfter(anterior.fechaInicio) }
    return listOfNotNull(inicial, nuevo.toVersion(vigencia))
}

/** La versión que rige en [fecha]: la última que empieza antes o, si no hay, la más antigua. */
fun List<HabitoVersion>.vigenteEn(fecha: LocalDate): HabitoVersion =
    lastOrNull { !it.fechaInicio.isAfter(fecha) } ?: first()

/** Una pausa no puede terminar antes de empezar. */
fun puedeReanudar(inicioPausa: LocalDate?, fin: LocalDate): Boolean =
    inicioPausa == null || !fin.isBefore(inicioPausa)

/** La pausa en curso de un hábito pausado no se borra: quedaría pausado sin periodo. */
fun puedeBorrarPausa(habito: Habito, pausa: HabitoPausa, hoy: LocalDate = LocalDate.now()): Boolean =
    !(habito.pausado && (pausa.fechaFin == null || pausa.cubre(hoy)))

/** Las pausas son intervalos [inicio, fin). */
fun HabitoPausa.cubre(fecha: LocalDate): Boolean =
    !fecha.isBefore(fechaInicio) && (fechaFin == null || fecha.isBefore(fechaFin))

fun List<HabitoPausa>.pausaEn(fecha: LocalDate): HabitoPausa? = filter { it.cubre(fecha) }.maxByOrNull { it.fechaInicio }

/** La próxima pausa que todavía no ha empezado, o null. */
fun List<HabitoPausa>.pausaProgramada(hoy: LocalDate): HabitoPausa? =
    filter { it.fechaInicio.isAfter(hoy) && it.fechaFin?.isAfter(it.fechaInicio) != false }.minByOrNull { it.fechaInicio }

/**
 * El hábito con su indicador de pausa al día. Quien manda son las fechas: está en pausa si [hoy] cae
 * dentro de un periodo. `pausado` y sus fechas son solo la copia que leen las pantallas y la nube.
 * Lo que no encaja en ningún caso de aquí se deja como está.
 */
fun conEstadoDePausa(habito: Habito, pausas: List<HabitoPausa>, hoy: LocalDate): Habito {
    if (habito.archivado) return habito
    val vigente = pausas.pausaEn(hoy)
    if (vigente != null) {
        return if (habito.pausado) habito
        else habito.copy(pausado = true, fechaInicioPausa = vigente.fechaInicio, fechaFinPausa = vigente.fechaFin)
    }
    if (!habito.pausado) return habito
    // Marcado como en pausa antes de que empiece
    if (habito.fechaInicioPausa?.isAfter(hoy) == true) {
        return habito.copy(pausado = false, fechaInicioPausa = null, fechaFinPausa = null)
    }
    // La pausa tenía fecha de fin y ya ha llegado
    val terminada = pausas.firstOrNull {
        it.fechaInicio == habito.fechaInicioPausa && it.fechaFin != null && !it.fechaFin.isAfter(hoy)
    }
    return if (terminada == null) habito else habito.copy(pausado = false, fechaFinPausa = terminada.fechaFin)
}

private val FECHA_PAUSA = java.time.format.DateTimeFormatter.ofPattern("d MMM yyyy", java.util.Locale("es"))

fun textoPausaProgramada(pausa: HabitoPausa): String =
    "Pausa programada desde el ${pausa.fechaInicio.format(FECHA_PAUSA)}" +
        (pausa.fechaFin?.let { " hasta el ${it.format(FECHA_PAUSA)}" } ?: "")

/** En pausa, el peso en el % general baja hasta 0 a los 180 días desde el inicio de la pausa. */
fun pesoConPausa(pesoBase: Long, habito: Habito, hoy: LocalDate): Long {
    val inicio = habito.fechaInicioPausa
    if (!habito.pausado || inicio == null) return pesoBase
    val dias = java.time.temporal.ChronoUnit.DAYS.between(inicio, hoy).toInt().coerceAtLeast(0)
    return (pesoBase * maxOf(0.0, (180 - dias) / 180.0)).toLong()
}

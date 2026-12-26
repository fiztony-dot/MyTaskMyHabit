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

/** La pausa abierta de un hábito pausado no se borra: quedaría pausado sin periodo. */
fun puedeBorrarPausa(habito: Habito, pausa: HabitoPausa): Boolean =
    !(habito.pausado && pausa.fechaFin == null)

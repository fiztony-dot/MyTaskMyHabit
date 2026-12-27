package com.example.mistareasapp.core.health

import java.util.Locale

private val ES = Locale("es", "ES")

fun nombreTipoEjercicio(tipo: Int): String = when (tipo) {
    0 -> "Entrenamiento libre" // así llama Zepp al modo genérico
    8 -> "Bicicleta"
    9 -> "Bicicleta estática"
    37 -> "Senderismo"
    56 -> "Carrera"
    70 -> "Fuerza"
    73 -> "Natación en aguas abiertas"
    74 -> "Natación en piscina"
    79 -> "Caminata"
    81 -> "Halterofilia"
    else -> "Tipo $tipo"
}

fun nombreTramo(tipo: Int): String = when (tipo) {
    39 -> "Pausa"
    44 -> "Descanso"
    62 -> "Natación"
    else -> "Actividad"
}

fun formatoDuracion(segundos: Long): String {
    val horas = segundos / 3600
    val minutos = segundos % 3600 / 60
    return when {
        horas > 0 -> "$horas h ${"%02d".format(minutos)} min"
        minutos > 0 -> if (segundos % 60 == 0L) "$minutos min" else "$minutos min ${segundos % 60} s"
        else -> "$segundos s"
    }
}

/** «—» cuando el dato falta: no es lo mismo que cero. */
fun formatoDistancia(metros: Double?): String = when {
    metros == null -> "—"
    metros < 1000 -> "${Math.round(metros)} m"
    else -> String.format(ES, "%.2f km", metros / 1000)
}

fun formatoKcal(kcal: Double?): String = if (kcal == null) "—" else "${Math.round(kcal)} kcal"

fun formatoPulso(bpm: Long?): String = if (bpm == null) "—" else "$bpm ppm"

fun formatoNumero(n: Long): String = String.format(ES, "%,d", n)

/** El objetivo escrito por el usuario, o null si no vale. */
fun objetivoValido(texto: String): Int? = texto.trim().toIntOrNull()?.takeIf { it in 100..100_000 }

val ETIQUETAS = listOf("Fuerza", "Pádel", "Spinning", "Caminata", "Running", "Natación", "Otro")

private const val LARGO_ETIQUETA = 40

/** Sin espacios sobrantes y acortada; null si queda vacía. */
fun limpiarEtiqueta(texto: String): String? =
    texto.trim().replace(Regex("\\s+"), " ").take(LARGO_ETIQUETA).trim().ifEmpty { null }

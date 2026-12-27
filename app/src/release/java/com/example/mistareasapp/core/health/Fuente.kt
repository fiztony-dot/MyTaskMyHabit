package com.example.mistareasapp.core.health

import android.content.Context

fun fuenteSalud(context: Context): FuenteSalud? = fuenteHealthConnect(context)

fun fuenteFalsaActiva(context: Context): Boolean = false

package com.example.mistareasapp.data.health

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

/*
 * Tablas de `salud_db`. Los valores que faltan son null, nunca 0. Las fechas de día van como
 * texto ISO (yyyy-MM-dd).
 */

@Entity(
    tableName = "ejercicio_sesiones",
    primaryKeys = ["origen", "inicioMs"],
    indices = [Index("hcId"), Index("fecha"), Index("tipo", "fecha")]
)
data class SesionEntidad(
    val origen: String,
    val inicioMs: Long,
    val hcId: String,
    val finMs: Long,
    val desfaseSeg: Int,
    /** Día local según el desfase de la propia sesión: un viaje no la cambia de día. */
    val fecha: String,
    val tipo: Int,
    val titulo: String?,
    val duracionSeg: Long,
    /** Duración menos pausas y descansos. */
    val activoSeg: Long,
    val distanciaM: Double?,
    val kcalActivas: Double?,
    val kcalTotales: Double?,
    val fcMedia: Long?,
    val fcMaxima: Long?,
    val modificadoMs: Long,
    /** Borrado lógico: solo ante un aviso de borrado de Health Connect. */
    val eliminadoMs: Long?
)

@Entity(
    tableName = "ejercicio_segmentos",
    primaryKeys = ["origen", "inicioSesionMs", "indice"],
    foreignKeys = [ForeignKey(
        entity = SesionEntidad::class,
        parentColumns = ["origen", "inicioMs"],
        childColumns = ["origen", "inicioSesionMs"],
        onDelete = ForeignKey.CASCADE
    )]
)
data class SegmentoEntidad(
    val origen: String,
    val inicioSesionMs: Long,
    val indice: Int,
    val inicioMs: Long,
    val finMs: Long,
    val tipo: Int,
    val repeticiones: Int
)

@Entity(tableName = "ejercicio_pasos_diarios")
data class PasosDiaEntidad(
    @PrimaryKey val fecha: String,
    val pasos: Long?,
    val distanciaM: Double?,
    /** El objetivo vigente cuando se guardó el día por primera vez. */
    val objetivo: Int,
    val actualizadoMs: Long
)

@Entity(tableName = "ejercicio_fc_reposo")
data class ReposoEntidad(
    @PrimaryKey val fecha: String,
    val bpm: Long,
    val actualizadoMs: Long
)

/** Tabla aparte a propósito: reimportar o actualizar una sesión no puede pisar la etiqueta. */
@Entity(tableName = "ejercicio_etiquetas", primaryKeys = ["origen", "inicioMs"])
data class EtiquetaEntidad(
    val origen: String,
    val inicioMs: Long,
    val etiqueta: String
)

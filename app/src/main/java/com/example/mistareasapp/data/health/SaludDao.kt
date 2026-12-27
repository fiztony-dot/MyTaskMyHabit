package com.example.mistareasapp.data.health

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

/** Sin `REPLACE` (lección de H8): insertar y actualizar son operaciones distintas. */
@Dao
interface SaludDao {
    // ── Sesiones ────────────────────────────────────────────────────────────

    @Query("SELECT * FROM ejercicio_sesiones WHERE origen = :origen AND inicioMs = :inicioMs")
    suspend fun sesion(origen: String, inicioMs: Long): SesionEntidad?

    @Query("SELECT * FROM ejercicio_sesiones WHERE hcId = :hcId")
    suspend fun sesionesConHcId(hcId: String): List<SesionEntidad>

    @Query("SELECT * FROM ejercicio_sesiones WHERE eliminadoMs IS NULL AND inicioMs >= :desdeMs AND inicioMs <= :hastaMs")
    suspend fun vivasEntre(desdeMs: Long, hastaMs: Long): List<SesionEntidad>

    @Query("SELECT * FROM ejercicio_sesiones WHERE eliminadoMs IS NULL ORDER BY inicioMs DESC LIMIT :cuantas")
    fun ultimas(cuantas: Int): Flow<List<SesionEntidad>>

    @Query("SELECT COUNT(*) FROM ejercicio_sesiones WHERE eliminadoMs IS NULL")
    suspend fun contarSesiones(): Int

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertar(sesion: SesionEntidad)

    @Update
    suspend fun actualizar(sesion: SesionEntidad)

    @Query("UPDATE ejercicio_sesiones SET eliminadoMs = :cuando WHERE origen = :origen AND inicioMs = :inicioMs AND eliminadoMs IS NULL")
    suspend fun marcarEliminada(origen: String, inicioMs: Long, cuando: Long)

    @Query("SELECT * FROM ejercicio_sesiones WHERE eliminadoMs IS NULL ORDER BY inicioMs")
    suspend fun todasLasSesionesVivas(): List<SesionEntidad>

    @Query("SELECT * FROM ejercicio_segmentos")
    suspend fun todosLosSegmentos(): List<SegmentoEntidad>

    @Query("SELECT * FROM ejercicio_pasos_diarios ORDER BY fecha")
    suspend fun todosLosPasos(): List<PasosDiaEntidad>

    @Query("SELECT * FROM ejercicio_fc_reposo ORDER BY fecha")
    suspend fun todoElReposo(): List<ReposoEntidad>

    @Query("SELECT * FROM ejercicio_etiquetas")
    suspend fun todasLasEtiquetas(): List<EtiquetaEntidad>

    // ── Segmentos ───────────────────────────────────────────────────────────

    @Query("SELECT * FROM ejercicio_segmentos WHERE origen = :origen AND inicioSesionMs = :inicioMs ORDER BY indice")
    suspend fun segmentos(origen: String, inicioMs: Long): List<SegmentoEntidad>

    @Query("DELETE FROM ejercicio_segmentos WHERE origen = :origen AND inicioSesionMs = :inicioMs")
    suspend fun borrarSegmentos(origen: String, inicioMs: Long)

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertarSegmentos(segmentos: List<SegmentoEntidad>)

    /** Inserta o actualiza por (origen, inicio) y sustituye sus segmentos, todo o nada. */
    @Transaction
    suspend fun guardarSesion(sesion: SesionEntidad, segmentos: List<SegmentoEntidad>) {
        if (sesion(sesion.origen, sesion.inicioMs) == null) insertar(sesion) else actualizar(sesion)
        borrarSegmentos(sesion.origen, sesion.inicioMs)
        insertarSegmentos(segmentos)
    }

    // ── Pasos y reposo ──────────────────────────────────────────────────────

    @Query("SELECT * FROM ejercicio_pasos_diarios WHERE fecha = :fecha")
    suspend fun pasosDe(fecha: String): PasosDiaEntidad?

    @Query("SELECT * FROM ejercicio_pasos_diarios WHERE fecha = :fecha")
    fun observarPasos(fecha: String): Flow<PasosDiaEntidad?>

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertar(dia: PasosDiaEntidad)

    @Update
    suspend fun actualizar(dia: PasosDiaEntidad)

    @Query("SELECT * FROM ejercicio_fc_reposo WHERE fecha = :fecha")
    suspend fun reposoDe(fecha: String): ReposoEntidad?

    @Query("SELECT * FROM ejercicio_fc_reposo ORDER BY fecha DESC LIMIT 1")
    fun ultimoReposo(): Flow<ReposoEntidad?>

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertar(reposo: ReposoEntidad)

    @Update
    suspend fun actualizar(reposo: ReposoEntidad)

    @Query("SELECT MIN(f) FROM (SELECT MIN(fecha) AS f FROM ejercicio_sesiones UNION ALL SELECT MIN(fecha) FROM ejercicio_pasos_diarios UNION ALL SELECT MIN(fecha) FROM ejercicio_fc_reposo)")
    fun primerDia(): Flow<String?>

    // ── Etiquetas ───────────────────────────────────────────────────────────

    @Query("SELECT * FROM ejercicio_etiquetas")
    fun etiquetas(): Flow<List<EtiquetaEntidad>>

    @Query("SELECT * FROM ejercicio_etiquetas WHERE origen = :origen AND inicioMs = :inicioMs")
    suspend fun etiqueta(origen: String, inicioMs: Long): EtiquetaEntidad?

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertar(etiqueta: EtiquetaEntidad)

    @Update
    suspend fun actualizar(etiqueta: EtiquetaEntidad)

    @Query("DELETE FROM ejercicio_etiquetas WHERE origen = :origen AND inicioMs = :inicioMs")
    suspend fun quitarEtiqueta(origen: String, inicioMs: Long)

    @Transaction
    suspend fun etiquetar(etiqueta: EtiquetaEntidad) {
        if (etiqueta(etiqueta.origen, etiqueta.inicioMs) == null) insertar(etiqueta) else actualizar(etiqueta)
    }
}

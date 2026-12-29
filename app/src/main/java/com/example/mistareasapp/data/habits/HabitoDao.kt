// Ubicación: data/habits/HabitoDao.kt
package com.example.mistareasapp.data.habits

import androidx.room.*
import kotlinx.coroutines.flow.Flow
import java.time.LocalDate

@Dao
interface HabitoDao {

    // --- GESTIÓN DE HÁBITOS ---
    @Query("SELECT * FROM habitos WHERE archivado = 0 ORDER BY orden ASC, id ASC")
    fun obtenerTodosLosHabitos(): Flow<List<Habito>>

    @Query("SELECT * FROM habitos WHERE archivado = 1 ORDER BY nombre ASC")
    fun obtenerHabitosArchivados(): Flow<List<Habito>>

    // ABORT y nunca REPLACE: reemplazar borra la fila anterior y, en cascada, todo su histórico
    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertarHabito(habito: Habito): Long

    @Delete
    suspend fun eliminarHabito(habito: Habito)

    @Update
    suspend fun actualizarHabito(habito: Habito)

    // Obtiene el historial de un hábito para un día concreto
    @Query("SELECT * FROM habitos_historial WHERE habitoId = :habitoId AND fecha = :fecha ORDER BY id DESC LIMIT 1")
    suspend fun obtenerProgresoDiario(habitoId: Long, fecha: LocalDate): HabitoHistorial?

    // Inserta o actualiza el progreso de un día (ej: sumar un vaso de agua)
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertProgreso(historial: HabitoHistorial)

    @Delete
    suspend fun eliminarProgreso(historial: HabitoHistorial)

    // Obtiene todos los registros de un hábito para estadísticas/gráficas
    @Query("SELECT * FROM habitos_historial WHERE habitoId = :habitoId ORDER BY fecha ASC")
    fun obtenerHistorialCompleto(habitoId: Long): Flow<List<HabitoHistorial>>

    @Query("SELECT * FROM habitos_historial WHERE habitoId = :habitoId ORDER BY fecha ASC")
    suspend fun obtenerHistorialCompletoSincrono(habitoId: Long): List<HabitoHistorial>

    // Elimina el historial si se borra el hábito (Cascada manual si no se usa ForeignKey)
    @Query("DELETE FROM habitos_historial WHERE habitoId = :habitoId")
    suspend fun eliminarHistorialDeHabito(habitoId: Long)

    // --- GESTIÓN DE CATEGORÍAS ---
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertarCategoria(categoria: CategoriaHabito)

    @Update
    suspend fun actualizarCategoria(categoria: CategoriaHabito)

    @Delete
    suspend fun eliminarCategoria(categoria: CategoriaHabito)

    @Query("SELECT * FROM habitos_categorias ORDER BY orden ASC, id ASC")
    fun obtenerCategorias(): Flow<List<CategoriaHabito>>

    @Query("SELECT MAX(orden) FROM habitos_categorias")
    suspend fun maximoOrdenCategoria(): Int?

    // --- GESTIÓN DE TAREAS ESPECÍFICAS ---
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertarTareaHabito(tarea: TareaHabito)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertarTareasHabito(tareas: List<TareaHabito>)

    @Update
    suspend fun actualizarTareaHabito(tarea: TareaHabito)

    @Delete
    suspend fun eliminarTareaHabito(tarea: TareaHabito)

    @Query("SELECT * FROM habitos_tareas_especificas WHERE habitoId = :habitoId ORDER BY id ASC")
    fun obtenerTareasDeHabito(habitoId: Long): Flow<List<TareaHabito>>

    @Query("SELECT COUNT(*) FROM habitos_tareas_especificas WHERE habitoId = :habitoId")
    suspend fun contarTareasDeHabito(habitoId: Long): Int

    @Transaction
    suspend fun insertarHabitoConTareas(habito: Habito, tareas: List<TareaHabito>): Long {
        val habitoId = insertarHabito(habito)
        if (tareas.isNotEmpty()) {
            insertarTareasHabito(tareas.map { it.copy(habitoId = habitoId) })
        }
        return habitoId
    }

    /** Todo lo que cambia al guardar una edición, o nada. */
    @Transaction
    suspend fun guardarEdicion(
        habito: Habito,
        versiones: List<HabitoVersion>,
        tareasEliminadas: List<TareaHabito>,
        tareasNuevas: List<TareaHabito>
    ) {
        actualizarHabito(habito)
        versiones.forEach { insertarVersion(it) }
        tareasEliminadas.forEach { eliminarTareaHabito(it) }
        tareasNuevas.forEach { insertarTareaHabito(it) }
    }

    @Transaction
    suspend fun pausar(habito: Habito, pausa: HabitoPausa) {
        actualizarHabito(habito)
        insertarPausa(pausa)
    }

    @Transaction
    suspend fun reanudar(habito: Habito, fechaFin: LocalDate) {
        actualizarHabito(habito)
        cerrarPausaActiva(habito.id, fechaFin)
    }

    /** Pone `pausado` de acuerdo con las fechas de las pausas: una programada empieza o una con fin termina. */
    @Transaction
    suspend fun ponerAlDiaPausas(hoy: LocalDate) {
        obtenerHabitosSinArchivar().forEach { habito ->
            val alDia = conEstadoDePausa(habito, obtenerPausas(habito.id), hoy)
            if (alDia != habito) actualizarHabito(alDia)
        }
    }

    @Query("SELECT * FROM habitos WHERE archivado = 0")
    suspend fun obtenerHabitosSinArchivar(): List<Habito>

    @Update
    suspend fun actualizarPausa(pausa: HabitoPausa)

    @Transaction
    suspend fun eliminarHabitoCompleto(habito: Habito) {
        eliminarHistorialDeHabito(habito.id)
        eliminarTareasHistorialDeHabito(habito.id)
        eliminarVersionesDeHabito(habito.id)
        eliminarPausasDeHabito(habito.id)
        eliminarHabito(habito)
    }


    @Query("SELECT * FROM habitos WHERE activo = 1 ORDER BY orden ASC, id ASC")
    fun obtenerHabitosActivos(): Flow<List<Habito>>

    @Query("SELECT * FROM habitos WHERE activo = 1 AND archivado = 0 AND alerta_activada = 1")
    suspend fun obtenerHabitosConAlertaActiva(): List<Habito>

    @Query("UPDATE habitos SET orden = :orden WHERE id = :id")
    suspend fun actualizarOrdenHabito(id: Long, orden: Int)

    // Para las estadísticas rápidas
    @Query("SELECT COUNT(*) FROM habitos_historial WHERE habitoId = :habitoId AND completado = 1")
    fun obtenerDiasCompletados(habitoId: Long): Flow<Int>

    // Para calcular la racha (obtiene las fechas de cumplimiento ordenadas)
    @Query("SELECT fecha FROM habitos_historial WHERE habitoId = :habitoId AND completado = 1 ORDER BY fecha DESC")
    fun obtenerFechasCompletadas(habitoId: Long): Flow<List<LocalDate>>

    // Para la vista semanal: historial de un hábito entre dos fechas (suspend)
    @Query("SELECT * FROM habitos_historial WHERE habitoId = :habitoId AND fecha BETWEEN :inicio AND :fin ORDER BY fecha ASC")
    suspend fun obtenerHistorialEntreFechas(habitoId: Long, inicio: LocalDate, fin: LocalDate): List<HabitoHistorial>

    // Para la vista mensual: reactivo como Flow
    @Query("SELECT * FROM habitos_historial WHERE habitoId = :habitoId AND fecha BETWEEN :inicio AND :fin ORDER BY fecha ASC")
    fun obtenerHistorialEntreFechasFlow(habitoId: Long, inicio: LocalDate, fin: LocalDate): Flow<List<HabitoHistorial>>

    // --- HISTORIAL POR TAREA Y FECHA ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertTareasHistorial(historial: List<TareaHabitoHistorial>)

    @Query("SELECT * FROM tareas_habito_historial WHERE habitoId = :habitoId AND fecha = :fecha")
    fun obtenerTareasHistorialPorFechaFlow(habitoId: Long, fecha: LocalDate): Flow<List<TareaHabitoHistorial>>

    @Query("DELETE FROM tareas_habito_historial WHERE habitoId = :habitoId AND fecha = :fecha")
    suspend fun eliminarTareasHistorialPorFecha(habitoId: Long, fecha: LocalDate)

    @Query("DELETE FROM tareas_habito_historial WHERE habitoId = :habitoId")
    suspend fun eliminarTareasHistorialDeHabito(habitoId: Long)

    // --- VERSIONADO DE DEFINICIÓN ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertarVersion(version: HabitoVersion)

    /** Versiones de definición de un hábito, ordenadas cronológicamente (ASC). */
    @Query("SELECT * FROM habitos_versiones WHERE habitoId = :habitoId ORDER BY fechaInicio ASC, id ASC")
    suspend fun obtenerVersiones(habitoId: Long): List<HabitoVersion>

    @Query("DELETE FROM habitos_versiones WHERE habitoId = :habitoId")
    suspend fun eliminarVersionesDeHabito(habitoId: Long)

    /**
     * Flow que Room actualiza automáticamente cada vez que cambia habitos_historial.
     * Sustituye al _refreshTrigger manual.
     */
    @Query("SELECT COUNT(*) FROM habitos_historial")
    fun observarCambiosHistorial(): Flow<Int>

    // --- HISTORIAL DE PAUSAS ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertarPausa(pausa: HabitoPausa): Long

    @Query("SELECT * FROM habitos_pausas WHERE habitoId = :habitoId ORDER BY fechaInicio ASC")
    suspend fun obtenerPausas(habitoId: Long): List<HabitoPausa>

    @Query("SELECT * FROM habitos_pausas WHERE habitoId = :habitoId ORDER BY fechaInicio ASC")
    fun obtenerPausasFlow(habitoId: Long): Flow<List<HabitoPausa>>

    @Query("UPDATE habitos_pausas SET fechaFin = :fechaFin WHERE habitoId = :habitoId AND fechaFin IS NULL")
    suspend fun cerrarPausaActiva(habitoId: Long, fechaFin: LocalDate)

    @Query("DELETE FROM habitos_pausas WHERE habitoId = :habitoId")
    suspend fun eliminarPausasDeHabito(habitoId: Long)

    @Query("DELETE FROM habitos_pausas WHERE id = :id")
    suspend fun eliminarPausaPorId(id: Long)
}
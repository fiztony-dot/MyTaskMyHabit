package com.example.mistareasapp.data.health

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import com.example.mistareasapp.data.AperturaSinBorrado

const val NOMBRE_BASE_SALUD = "salud_db"

/** Versión del esquema. Solo se restauran copias de esta misma versión. */
const val VERSION_SALUD = 1

val TABLAS_SALUD = setOf(
    "ejercicio_sesiones", "ejercicio_segmentos", "ejercicio_pasos_diarios",
    "ejercicio_fc_reposo", "ejercicio_etiquetas"
)

/**
 * Datos de ejercicio, en un fichero distinto de `tareas_db`: no se migra con ella, no despierta
 * el detector de hábitos y restaurar una no toca la otra.
 */
@Database(
    entities = [
        SesionEntidad::class, SegmentoEntidad::class, PasosDiaEntidad::class,
        ReposoEntidad::class, EtiquetaEntidad::class
    ],
    version = VERSION_SALUD,
    exportSchema = false
)
abstract class SaludDatabase : RoomDatabase() {
    abstract fun dao(): SaludDao

    companion object {
        @Volatile
        private var instancia: SaludDatabase? = null

        fun obtener(context: Context): SaludDatabase = instancia ?: synchronized(this) {
            instancia ?: construir(context).also { instancia = it }
        }

        fun construir(context: Context): SaludDatabase =
            Room.databaseBuilder(context.applicationContext, SaludDatabase::class.java, NOMBRE_BASE_SALUD)
                .openHelperFactory(AperturaSinBorrado(context))
                // Un solo fichero cuando no se está escribiendo: se puede copiar tal cual
                .setJournalMode(JournalMode.TRUNCATE)
                .build()

        fun cerrar() = synchronized(this) {
            instancia?.close()
            instancia = null
        }
    }
}

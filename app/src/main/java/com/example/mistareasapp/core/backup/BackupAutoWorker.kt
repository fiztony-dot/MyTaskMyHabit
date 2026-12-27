package com.example.mistareasapp.core.backup

import android.content.Context
import android.util.Log
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.example.mistareasapp.data.AppDatabase
import com.example.mistareasapp.data.baseDanadaPendiente
import com.example.mistareasapp.data.pasaIntegridad
import com.example.mistareasapp.data.registrarBaseDanada
import java.io.File

class BackupAutoWorker(
    context: Context,
    params: WorkerParameters
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result {
        return try {
            val ctx = applicationContext
            val backupDir = getBackupDir(ctx).also { it.mkdirs() }
            val dbFile = ctx.getDatabasePath(DB_NAME)
            if (!dbFile.exists()) return Result.success()
            // Copiar una base dañada acabaría purgando las copias buenas
            if (baseDanadaPendiente(ctx, DB_NAME) != null) return Result.success()

            copiaDiaria(
                integra = { pasaIntegridad(dbFile) },
                registrarDanada = { registrarBaseDanada(ctx, DB_NAME) },
                copiarYPurgar = {
                    // Cerrar la BD para que todos los datos estén volcados al disco
                    val db = AppDatabase.getDatabase(ctx)
                    db.close()
                    AppDatabase.resetearInstancia()

                    // Copiar con timestamp
                    val dest = copiarBaseSinSobrescribir(dbFile, backupDir)
                    Log.d("BackupAuto", "Backup automático creado: ${dest.name}")

                    // Conservar las recientes (las hechas antes de importar van aparte)
                    copiasSobrantes(backupDir).forEach { it.delete() }
                }
            )

            Result.success()
        } catch (e: Exception) {
            Log.e("BackupAuto", "Error en backup automático: ${e.message}")
            Result.retry()
        }
    }

    companion object {
        const val DB_NAME = "tareas_db"

        fun getBackupDir(context: Context): File =
            File(context.getExternalFilesDir(null), "backups")
    }
}

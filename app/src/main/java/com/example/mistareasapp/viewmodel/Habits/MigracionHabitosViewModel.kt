package com.example.mistareasapp.viewmodel.Habits

import com.example.mistareasapp.core.backup.BackupAutoWorker
import com.example.mistareasapp.core.backup.CopiaCompleta
import com.example.mistareasapp.core.backup.copiasAntesDeImportar
import com.example.mistareasapp.data.AppDatabase
import com.example.mistareasapp.data.DatabaseBackup
import com.example.mistareasapp.data.habits.CopiaLocal
import com.example.mistareasapp.data.habits.CopiasHabitos
import com.example.mistareasapp.data.habits.HabitosBackup
import com.example.mistareasapp.data.habits.listarCopias
import android.app.Application
import android.net.Uri
import android.util.Log
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.mistareasapp.data.habits.migracion.ApiHabitos
import com.example.mistareasapp.data.habits.migracion.ErrorNube
import com.example.mistareasapp.data.habits.migracion.EstadoMigracion
import com.example.mistareasapp.data.habits.migracion.Preparacion
import com.example.mistareasapp.data.habits.migracion.TablaHabitos
import com.example.mistareasapp.data.habits.migracion.comparar
import com.example.mistareasapp.data.habits.migracion.construirCopia
import com.example.mistareasapp.data.habits.migracion.leerHabitosLocales
import com.example.mistareasapp.data.habits.migracion.lotes
import com.example.mistareasapp.data.habits.migracion.operaciones
import com.example.mistareasapp.data.habits.migracion.preparar
import com.example.mistareasapp.data.habits.migracion.subir
import com.example.mistareasapp.data.habits.sincro.SincroHabitos
import java.time.Instant
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class EstadoCopiaNube(
    /** Texto de la tarea en curso, o null si no hay ninguna. */
    val ocupado: String? = null,
    val progreso: Float? = null,
    val informe: List<String> = emptyList(),
    val error: String? = null
)

class MigracionHabitosViewModel(app: Application) : AndroidViewModel(app) {
    private val _estado = MutableStateFlow(EstadoCopiaNube())
    val estado = _estado.asStateFlow()
    val ultimaSubida = EstadoMigracion.ultimaSubida(app)
    val ultimaVerificacion = EstadoMigracion.ultimaVerificacion(app)
    val sincro = SincroHabitos.almacen(app).estado

    fun sincronizarAhora() {
        viewModelScope.launch(Dispatchers.IO) {
            SincroHabitos.almacen(getApplication()).actualizar { it.copy(sesionCaducada = false, ultimoError = null) }
            SincroHabitos.detectarCambios(getApplication())
            SincroHabitos.programarEnvio(getApplication(), 0)
        }
    }

    fun aplicarBorradosRetenidos() {
        viewModelScope.launch(Dispatchers.IO) {
            SincroHabitos.detectarCambios(getApplication(), permitirMasivo = true)
            SincroHabitos.programarEnvio(getApplication(), 0)
        }
    }

    val copiaExportada: Boolean get() = copiaEnEstaSesion

    private val _copias = MutableStateFlow(emptyList<CopiaLocal>())
    val copias = _copias.asStateFlow()

    private val _copiasCompletas = MutableStateFlow(emptyList<CopiaCompleta>())
    val copiasCompletas = _copiasCompletas.asStateFlow()

    fun cargarCopias() {
        viewModelScope.launch(Dispatchers.IO) {
            _copias.value = listarCopias(CopiasHabitos.carpeta(getApplication()))
            _copiasCompletas.value = copiasAntesDeImportar(BackupAutoWorker.getBackupDir(getApplication()))
        }
    }

    /** Restaura la base entera (tareas, hábitos y compra) y reinicia la app. */
    fun restaurarCompleta(copia: CopiaCompleta) = tarea("Restaurando…") {
        val app = getApplication<Application>()
        // Como en «Copias de Seguridad»: restaurar es también la salida si la base actual está dañada
        DatabaseBackup.crearBackupSeguridad(app)
        DatabaseBackup.restaurarDesdeArchivo(app, copia.fichero)
        DatabaseBackup.reiniciarApp(app)
        listOf("✅ Copia restaurada")
    }

    /** Saca una copia automática a donde elija el usuario. */
    fun guardarFuera(copia: CopiaLocal, destino: Uri) = tarea("Guardando…") {
        val resolver = getApplication<Application>().contentResolver
        resolver.openOutputStream(destino, "wt")?.use { it.write(copia.fichero.readBytes()) }
            ?: error("No se pudo abrir el fichero")
        listOf("Copia guardada fuera de la app")
    }

    fun restaurar(copia: CopiaLocal) = tarea("Restaurando…") {
        // Se lee antes de restaurar: la copia previa puede desalojar la más antigua
        val contenido = copia.fichero.readText()
        check(HabitosBackup.restaurar(getApplication(), contenido)) { "No es una copia de hábitos" }
        // Las pantallas abiertas se vuelven a consultar sin reiniciar la app
        AppDatabase.getDatabase(getApplication()).invalidationTracker.refreshVersionsAsync()
        _copias.value = listarCopias(CopiasHabitos.carpeta(getApplication()))
        val datos = leerHabitosLocales(getApplication())
        listOf("✅ Copia restaurada. Antes se ha guardado otra con lo que había.") +
            TablaHabitos.entries.map { "${it.etiqueta}: ${datos[it.local].orEmpty().size}" }
    }

    fun exportar(destino: Uri) = tarea("Exportando…") {
        val datos = leerHabitosLocales(getApplication())
        val contenido = construirCopia(datos, Instant.now().toString()).toByteArray(Charsets.UTF_8)
        val resolver = getApplication<Application>().contentResolver
        resolver.openOutputStream(destino, "wt")?.use { it.write(contenido) }
            ?: error("No se pudo abrir el fichero")
        copiaEnEstaSesion = true
        listOf("Copia guardada (${contenido.size / 1024} KB)") +
            TablaHabitos.entries.map { "${it.etiqueta}: ${datos[it.local].orEmpty().size}" }
    }

    fun comprobarSinSubir() = tarea("Calculando…") {
        val preparacion = preparar(leerHabitosLocales(getApplication()))
        listOf("Simulación: no se ha enviado nada") + resumen(preparacion) +
            "Se enviarían ${preparacion.total} filas en ${lotes(operaciones(preparacion, ahora())).size} lote(s)"
    }

    fun subirALaNube() = tarea("Subiendo…") {
        val preparacion = preparar(leerHabitosLocales(getApplication()))
        val ops = operaciones(preparacion, ahora())
        val resultado = subir(ops, ApiHabitos::enviarCambios, alAvanzar = { enviadas, total ->
            _estado.update { it.copy(progreso = enviadas.toFloat() / total) }
        })
        EstadoMigracion.guardarSubida(
            getApplication(),
            "${marca()} · ${resultado.aplicadas} de ${resultado.enviadas} filas, ${resultado.rechazadas.size} rechazadas"
        )
        Log.i(TAG, "Subida: enviadas=${resultado.enviadas} aplicadas=${resultado.aplicadas} rechazadas=${resultado.rechazadas.size}")

        val informe = mutableListOf("Subidas ${resultado.aplicadas} de ${resultado.enviadas} filas")
        if (resultado.rechazadas.isNotEmpty()) {
            informe += "Rechazadas: ${resultado.rechazadas.size}. Primeras:"
            informe += resultado.rechazadas.take(10).map { "• $it" }
        }
        _estado.update { it.copy(ocupado = "Verificando…", progreso = null, informe = informe.toList()) }
        informe + verificacion(preparacion)
    }

    fun verificar() = tarea("Verificando…") { verificacion(preparar(leerHabitosLocales(getApplication()))) }

    private suspend fun verificacion(preparacion: Preparacion): List<String> {
        val diferencias = comparar(preparacion, ApiHabitos.leerTodo())
        val resultado = if (diferencias.isEmpty()) "Verificación correcta" else "${diferencias.size} diferencias"
        val contadores = preparacion.tablas.joinToString(", ") { "${it.tabla.etiqueta} ${it.filas.size}" }
        EstadoMigracion.guardarVerificacion(getApplication(), "${marca()} · $resultado · $contadores")
        Log.i(TAG, "Verificación: diferencias=${diferencias.size}")
        return if (diferencias.isEmpty()) listOf("✅ Verificación correcta")
        else listOf("⚠️ $resultado:") + diferencias.take(30).map { "• $it" }
    }

    private fun resumen(preparacion: Preparacion): List<String> = preparacion.tablas.map {
        buildString {
            append("${it.tabla.etiqueta}: ${it.filas.size}")
            if (it.reducidas > 0) append(" (${it.reducidas} repetidas del mismo día se reducen)")
            if (it.huerfanas > 0) append(" (${it.huerfanas} de hábitos borrados no se suben)")
        }
    } + "Hábitos sin versión inicial: ${preparacion.habitosSinVersionInicial}"

    private fun tarea(texto: String, trabajo: suspend () -> List<String>) {
        if (_estado.value.ocupado != null) return
        _estado.value = EstadoCopiaNube(ocupado = texto)
        viewModelScope.launch {
            try {
                val informe = withContext(Dispatchers.IO) { trabajo() }
                _estado.value = EstadoCopiaNube(informe = informe)
            } catch (e: CancellationException) {
                throw e
            } catch (e: ErrorNube) {
                Log.w(TAG, "Error de nube: ${e.javaClass.simpleName}")
                _estado.update { it.copy(ocupado = null, progreso = null, error = e.message) }
            } catch (e: Exception) {
                // Sin mensaje de la excepción en el log: podría contener datos de hábitos
                Log.w(TAG, "Error: ${e.javaClass.simpleName}")
                _estado.update {
                    it.copy(ocupado = null, progreso = null, error = "No se ha podido completar (${e.javaClass.simpleName}).")
                }
            }
        }
    }

    private fun ahora() = Instant.now().toString()
    private fun marca() = LocalDateTime.now().format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm"))

    private companion object {
        const val TAG = "HABITOS_NUBE"
        var copiaEnEstaSesion = false
    }
}

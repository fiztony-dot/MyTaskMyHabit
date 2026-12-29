package com.example.mistareasapp.ui.screens.health

import android.app.Application
import android.util.Log
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.mistareasapp.core.backup.CopiasSalud
import com.example.mistareasapp.core.health.AlmacenEjercicio
import com.example.mistareasapp.core.health.ImportadorEjercicio
import com.example.mistareasapp.core.health.Permisos
import com.example.mistareasapp.core.health.fuenteFalsaActiva
import com.example.mistareasapp.core.health.fuenteSalud
import com.example.mistareasapp.core.health.limpiarEtiqueta
import com.example.mistareasapp.core.health.segundoPlanoDisponible
import com.example.mistareasapp.core.network.ApiClient
import com.example.mistareasapp.data.health.EtiquetaEntidad
import com.example.mistareasapp.data.health.PasosDiaEntidad
import com.example.mistareasapp.data.health.ReposoEntidad
import com.example.mistareasapp.data.health.SaludDatabase
import com.example.mistareasapp.data.health.SegmentoEntidad
import com.example.mistareasapp.data.health.SesionEntidad
import com.example.mistareasapp.data.health.saludSana
import com.example.mistareasapp.data.health.sincro.SincroEjercicio
import com.example.mistareasapp.data.health.sincro.urlNube
import java.time.LocalDate
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class DatosEjercicio(
    val sesiones: List<SesionEntidad> = emptyList(),
    /** (origen, inicioMs) → etiqueta. */
    val etiquetas: Map<Pair<String, Long>, String> = emptyMap(),
    val pasosHoy: PasosDiaEntidad? = null,
    val reposo: ReposoEntidad? = null,
    val desde: String? = null
)

data class VistaEjercicio(
    val danada: Boolean = false,
    val leyendo: Boolean = false,
    /** null: Health Connect no está disponible o aún no se sabe. */
    val permisos: Permisos? = null,
    val datos: DatosEjercicio = DatosEjercicio()
)

const val AVISO_ENVIO_APAGADO =
    "El envío se ha apagado para no sustituir en la nube las etiquetas que ya estaban; " +
        "vuélvelo a encender cuando quieras."

class EjercicioViewModel(application: Application) : AndroidViewModel(application) {
    private val app = application
    private val almacen = AlmacenEjercicio.de(app)
    val estado = almacen.estado
    /** La lectura hecha antes de entrar: la pantalla vuelve a leer al abrirse y taparía la de fuera. */
    val lecturaAnteriorMs: Long? = almacen.leer().ultimaLecturaMs
    val datosInventados = fuenteFalsaActiva(app)
    val envio = SincroEjercicio.almacen(app).estado
    /** false solo en un emulador sin servidor falso. */
    val hayServidor = urlNube(app) != null

    private val _verificacion = MutableStateFlow<String?>(null)
    /** Resultado de «Verificar sin subir», o que se está haciendo. */
    val verificacion = _verificacion.asStateFlow()
    private val _verificando = MutableStateFlow(false)
    val verificando = _verificando.asStateFlow()

    private val _vista = MutableStateFlow(VistaEjercicio())
    val vista = _vista.asStateFlow()
    private val hoy = MutableStateFlow(LocalDate.now().toString())
    private var observada: SaludDatabase? = null
    private var observacion: Job? = null

    private val dao get() = SaludDatabase.obtener(app).dao()

    @OptIn(ExperimentalCoroutinesApi::class)
    private fun observar() {
        val db = SaludDatabase.obtener(app)
        if (observada === db) return
        observada = db
        observacion?.cancel()
        observacion = viewModelScope.launch {
            val dao = db.dao()
            val pasosHoy = hoy.flatMapLatest { dao.observarPasos(it) }
            combine(dao.ultimas(30), dao.etiquetas(), dao.ultimoReposo(), dao.primerDia()) { s, e, r, d ->
                DatosEjercicio(s, e.associate { (it.origen to it.inicioMs) to it.etiqueta }, null, r, d)
            }.combine(pasosHoy) { datos, pasos -> datos.copy(pasosHoy = pasos) }
                .collect { datos -> _vista.update { it.copy(datos = datos) } }
        }
    }

    /** Al abrir la pantalla y con «Actualizar». */
    fun actualizar() {
        if (_vista.value.leyendo) return
        _vista.update { it.copy(leyendo = true) }
        viewModelScope.launch(Dispatchers.IO) {
            try {
                if (!saludSana(app)) {
                    _vista.update { it.copy(danada = true) }
                    return@launch
                }
                _vista.update { it.copy(danada = false) }
                hoy.value = LocalDate.now().toString()
                observar()
                val fuente = fuenteSalud(app)
                val permisos = fuente?.permisos()
                _vista.update { it.copy(permisos = permisos) }
                if (fuente != null) ImportadorEjercicio(fuente, SaludDatabase.obtener(app), almacen).leer()
                SincroEjercicio.trasCambios(app)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("EJERCICIO", "Pantalla: ${e.javaClass.simpleName}")
                almacen.actualizar { it.copy(error = "No se ha podido leer (${e.javaClass.simpleName}).") }
            } finally {
                _vista.update { it.copy(leyendo = false) }
            }
        }
    }

    fun puedeLeerEnSegundoPlano() = segundoPlanoDisponible(app)

    suspend fun tramos(sesion: SesionEntidad): List<SegmentoEntidad> = dao.segmentos(sesion.origen, sesion.inicioMs)

    /** [texto] null o vacío quita la etiqueta. */
    fun etiquetar(sesion: SesionEntidad, texto: String?) {
        viewModelScope.launch(Dispatchers.IO) {
            val etiqueta = texto?.let(::limpiarEtiqueta)
            if (etiqueta == null) dao.quitarEtiqueta(sesion.origen, sesion.inicioMs)
            else dao.etiquetar(EtiquetaEntidad(sesion.origen, sesion.inicioMs, etiqueta))
            SincroEjercicio.trasCambios(app)
        }
    }

    fun activarEnvio(activo: Boolean) {
        _verificacion.value = null
        viewModelScope.launch(Dispatchers.IO) {
            SincroEjercicio.activar(app, activo)
            if (activo) almacen.actualizar { if (it.aviso == AVISO_ENVIO_APAGADO) it.copy(aviso = null) else it }
        }
    }

    private val _errorDeCero = MutableStateFlow<String?>(null)
    val errorDeCero = _errorDeCero.asStateFlow()

    /** Solo se llama desde la confirmación. */
    fun empezarDeCero() {
        if (_vista.value.leyendo) return
        _vista.update { it.copy(leyendo = true) }
        viewModelScope.launch(Dispatchers.IO) {
            val error = CopiasSalud.empezarDeCero(app)
            _errorDeCero.value = error
            if (error == null) {
                _verificacion.value = null
                almacen.actualizar { it.copy(aviso = AVISO_ENVIO_APAGADO) }
                _vista.update { it.copy(danada = false, datos = DatosEjercicio()) }
            }
            _vista.update { it.copy(leyendo = false) }
            // La lectura completa desde Health Connect
            if (error == null) actualizar()
        }
    }

    fun enviarAhora() {
        viewModelScope.launch(Dispatchers.IO) {
            if (!envio.value.activo) return@launch
            SincroEjercicio.almacen(app).actualizar { it.copy(sesionCaducada = false) }
            SincroEjercicio.enviador(app).reintentarErrores()
            SincroEjercicio.programarEnvio(app, 0)
        }
    }

    fun verificar() {
        if (_verificando.value) return
        _verificando.value = true
        viewModelScope.launch(Dispatchers.IO) {
            try {
                ApiClient.initFromStorage(app)
                _verificacion.value = SincroEjercicio.enviador(app).verificar()
            } finally {
                _verificando.value = false
            }
        }
    }

    fun cambiarObjetivo(pasos: Int) {
        viewModelScope.launch(Dispatchers.IO) { almacen.actualizar { it.copy(objetivo = pasos) } }
    }
}

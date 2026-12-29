package com.example.mistareasapp.viewmodel.Habits

import com.example.mistareasapp.data.habits.pausaEn
import com.example.mistareasapp.data.habits.pesoConPausa
import com.example.mistareasapp.data.habits.CopiasHabitos
import com.example.mistareasapp.data.habits.MotivoCopia
import com.example.mistareasapp.data.habits.puedeBorrarPausa
import com.example.mistareasapp.data.habits.puedeReanudar
import com.example.mistareasapp.data.habits.versionesAGuardar
import com.example.mistareasapp.data.habits.vigenteEn
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.mistareasapp.data.habits.*
import com.example.mistareasapp.data.habits.calcularPorcentajeLimite
import com.example.mistareasapp.data.habits.diasSemanaSet
import com.example.mistareasapp.data.habits.tieneDefinicionDistintaA
import com.example.mistareasapp.data.habits.toVersion
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.YearMonth
import java.time.temporal.ChronoUnit

enum class TipoVistaHabitos { FLASH, LISTADO, ESTADISTICAS }

class HabitosViewModel(private val habitoDao: HabitoDao) : ViewModel() {

    var vistaActual by mutableStateOf(TipoVistaHabitos.LISTADO)
        private set

    fun cambiarVista(nuevaVista: TipoVistaHabitos) {
        vistaActual = nuevaVista
    }

    var agruparPorCategoria by mutableStateOf(true)
        private set

    fun toggleAgruparPorCategoria() {
        agruparPorCategoria = !agruparPorCategoria
    }

    // --- BÚSQUEDA Y FILTRO ---

    var buscadorVisible by mutableStateOf(false)
    var mostrarBarraFiltro by mutableStateOf(false)

    private val _textoBusqueda = MutableStateFlow("")
    val textoBusqueda = _textoBusqueda.asStateFlow()

    private val _categoriaFiltro = MutableStateFlow<Long?>(null)
    val categoriaFiltro = _categoriaFiltro.asStateFlow()

    fun actualizarBusqueda(texto: String) { _textoBusqueda.value = texto }
    fun filtrarPorCategoria(id: Long?) { _categoriaFiltro.value = id }

    // --- FLUJOS DE DATOS ---

    val todosLosHabitos: Flow<List<Habito>> = habitoDao.obtenerTodosLosHabitos()
    val habitosPausados: StateFlow<List<Habito>> = todosLosHabitos
        .map { it.filter { h -> h.pausado } }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())
    private val habitosActivos: Flow<List<Habito>> = todosLosHabitos.map { it.filter { h -> !h.pausado } }
    val habitosArchivados: StateFlow<List<Habito>> = habitoDao.obtenerHabitosArchivados()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())
    val categoriasHabitos: Flow<List<CategoriaHabito>> = habitoDao.obtenerCategorias()

    private val dia = DiaHabitos()
    val fechaSeleccionada = dia.seleccionada
    val hoy = dia.hoy

    // Al abrir, al cambiar de día y al cambiar los hábitos: una pausa programada empieza sola
    init {
        viewModelScope.launch {
            combine(todosLosHabitos, dia.hoy) { _, fecha -> fecha }.collect { habitoDao.ponerAlDiaPausas(it) }
        }
    }
    // Reemite al cambiar la fecha elegida y también al cambiar el día del sistema
    private val fechaYDia = combine(dia.seleccionada, dia.hoy) { elegida, _ -> elegida }

    fun refrescarHoy() = dia.refrescar()

    private val _refreshTrigger = MutableStateFlow(0L)

    // Progreso del día seleccionado (para la vista Flash)
    val habitosConProgreso: StateFlow<List<HabitoConProgreso>> = combine(
        habitosActivos,
        fechaYDia,
        habitoDao.observarCambiosHistorial(),   // Room re-emite automáticamente al escribir en habitos_historial
        _textoBusqueda,
        _categoriaFiltro
    ) { listaHabitos, fecha, _, busqueda, categoriaId ->
        listaHabitos
            .filter { habito ->
                val dias = habito.diasSemanaSet()
                val cumpleDias = dias == null || fecha.dayOfWeek in dias
                val cumpleBusqueda = busqueda.isBlank() || habito.nombre.contains(busqueda, ignoreCase = true)
                val cumpleCategoria = categoriaId == null || habito.categoriaId == categoriaId
                cumpleDias && cumpleBusqueda && cumpleCategoria
            }
            .map { habito ->
                val progreso = habitoDao.obtenerProgresoDiario(habito.id, fecha)
                val (valorPeriodo, completadosPeriodo) = when (habito.frecuencia) {
                    FrecuenciaHabito.DIARIA -> Pair(
                        progreso?.valorProgreso ?: 0,
                        if (progreso?.completado == true) 1 else 0
                    )
                    FrecuenciaHabito.SEMANAL -> {
                        val inicio = fecha.with(DayOfWeek.MONDAY)
                        val fin = minOf(inicio.plusDays(6), LocalDate.now())
                        val hist = habitoDao.obtenerHistorialEntreFechas(habito.id, inicio, fin)
                            .groupBy { it.fecha }.values.map { it.maxByOrNull { e -> e.id }!! }
                        Pair(hist.sumOf { it.valorProgreso }, hist.count { it.completado })
                    }
                    FrecuenciaHabito.MENSUAL -> {
                        val inicio = fecha.withDayOfMonth(1)
                        val fin = minOf(fecha.withDayOfMonth(fecha.lengthOfMonth()), LocalDate.now())
                        val hist = habitoDao.obtenerHistorialEntreFechas(habito.id, inicio, fin)
                            .groupBy { it.fecha }.values.map { it.maxByOrNull { e -> e.id }!! }
                        Pair(hist.sumOf { it.valorProgreso }, hist.count { it.completado })
                    }
                }
                val pctHist = calcularPorcentajeHistorico(habito)
                val dva = diasVidaEfectivos(habito)
                val totalTareas = if (habito.esCompuestoPorTareas) habitoDao.contarTareasDeHabito(habito.id) else 0
                val valorPeriodoDecimal = if (habito.tipoObjetivo == TipoObjetivoHabito.LIMITE_MAXIMO) {
                    when (habito.frecuencia) {
                        FrecuenciaHabito.DIARIA -> progreso?.valorProgresoDecimal ?: 0.0
                        FrecuenciaHabito.SEMANAL -> {
                            val inicio = fecha.with(DayOfWeek.MONDAY)
                            val fin = minOf(inicio.plusDays(6), LocalDate.now())
                            habitoDao.obtenerHistorialEntreFechas(habito.id, inicio, fin)
                                .groupBy { it.fecha }.values.map { it.maxByOrNull { e -> e.id }!! }
                                .sumOf { it.valorProgresoDecimal }
                        }
                        FrecuenciaHabito.MENSUAL -> {
                            val inicio = fecha.withDayOfMonth(1)
                            val fin = minOf(fecha.withDayOfMonth(fecha.lengthOfMonth()), LocalDate.now())
                            habitoDao.obtenerHistorialEntreFechas(habito.id, inicio, fin)
                                .groupBy { it.fecha }.values.map { it.maxByOrNull { e -> e.id }!! }
                                .sumOf { it.valorProgresoDecimal }
                        }
                    }
                } else 0.0
                HabitoConProgreso(habito, progreso, valorPeriodo, completadosPeriodo, pctHist, dva, totalTareas, valorPeriodoDecimal)
            }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    // Historial de toda la semana (para la vista Listado)
    val habitosConHistorialSemanal: StateFlow<List<HabitoConHistorialSemanal>> = combine(
        habitosActivos,
        fechaYDia,
        habitoDao.observarCambiosHistorial(),
        _textoBusqueda,
        _categoriaFiltro
    ) { listaHabitos, fecha, _, busqueda, categoriaId ->
        val lunes = fecha.with(DayOfWeek.MONDAY)
        val domingo = lunes.plusDays(6)
        listaHabitos
            .filter { habito ->
                val cumpleBusqueda = busqueda.isBlank() || habito.nombre.contains(busqueda, ignoreCase = true)
                val cumpleCategoria = categoriaId == null || habito.categoriaId == categoriaId
                cumpleBusqueda && cumpleCategoria
            }
            .map { habito ->
            val historial = habitoDao.obtenerHistorialEntreFechas(habito.id, lunes, domingo)
            val mapaSemana = (0..6).associate { i ->
                val dia = lunes.plusDays(i.toLong())
                dia to historial.filter { it.fecha == dia }.maxByOrNull { it.id }
            }
            val progresoHoy = historial.filter { it.fecha == fecha }.maxByOrNull { it.id }
            val pctHistorico = calcularPorcentajeHistorico(habito)
            val dva = diasVidaEfectivos(habito)
            val versionActiva = obtenerVersionActivaEn(habito.id, lunes)
            val finAcumMes = minOf(domingo, LocalDate.now())
            val progresoMes = if (habito.frecuencia == FrecuenciaHabito.MENSUAL) {
                val primerDiaMes = fecha.withDayOfMonth(1)
                val historialMes = habitoDao.obtenerHistorialEntreFechas(habito.id, primerDiaMes, finAcumMes)
                if (habito.tipoObjetivo == TipoObjetivoHabito.CUANTITATIVO)
                    historialMes.sumOf { it.valorProgreso }
                else
                    historialMes.count { it.completado }
            } else 0
            val progresoMesDecimal = if (habito.frecuencia == FrecuenciaHabito.MENSUAL &&
                habito.tipoObjetivo == TipoObjetivoHabito.LIMITE_MAXIMO) {
                val primerDiaMes = fecha.withDayOfMonth(1)
                habitoDao.obtenerHistorialEntreFechas(habito.id, primerDiaMes, finAcumMes)
                    .sumOf { it.valorProgresoDecimal }
            } else 0.0
            HabitoConHistorialSemanal(habito, mapaSemana, progresoHoy, pctHistorico, dva, versionActiva, progresoMes, progresoMesDecimal)
        }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    // Estadísticas del hábito seleccionado
    private val _habitoIdEstadisticas = MutableStateFlow<Long?>(null)

    val estadisticasHabito: StateFlow<EstadisticasHabito> = _habitoIdEstadisticas
        .flatMapLatest { id ->
            if (id == null) flowOf(EstadisticasHabito())
            else combine(
                habitoDao.obtenerFechasCompletadas(id),
                habitosActivos
            ) { fechas, habitos -> Pair(fechas, habitos.firstOrNull { it.id == id }) }
            .transformLatest { (fechas, habito) ->
                emit(calcularEstadisticas(fechas, habito))
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), EstadisticasHabito())

    fun seleccionarHabitoEstadisticas(habitoId: Long) {
        _habitoIdEstadisticas.value = habitoId
    }

    // --- CRUD HÁBITOS ---

    /** [alTerminar] recibe false si no se ha guardado porque ya existe un hábito con ese id. */
    fun insertarHabito(habito: Habito, tareas: List<TareaHabito> = emptyList(), alTerminar: (Boolean) -> Unit) {
        viewModelScope.launch {
            val guardado = try {
                habitoDao.insertarHabitoConTareas(habito, tareas)
                true
            } catch (e: android.database.sqlite.SQLiteConstraintException) {
                // Sin el mensaje de la excepción: podría contener datos del hábito
                android.util.Log.w("HABITOS", "No se guardó el hábito: ${e.javaClass.simpleName}")
                false
            }
            alTerminar(guardado)
        }
    }

    /**
     * Guarda la edición entera en una transacción. Si reescribe el histórico (objetivo, fecha de
     * alta o tareas quitadas) antes se hace una copia; sin copia no se guarda nada.
     */
    fun guardarEdicion(
        anterior: Habito,
        nuevo: Habito,
        fechaVigencia: LocalDate?,
        tareasEliminadas: List<TareaHabito>,
        tareasNuevas: List<TareaHabito>,
        alTerminar: (Boolean) -> Unit
    ) {
        viewModelScope.launch {
            val reescribe = anterior.tieneDefinicionDistintaA(nuevo) ||
                anterior.fechaInicio != nuevo.fechaInicio || tareasEliminadas.isNotEmpty()
            if (reescribe && !CopiasHabitos.antesDe(MotivoCopia.EDITAR)) {
                alTerminar(false)
                return@launch
            }
            val versiones = versionesAGuardar(
                anterior, nuevo, fechaVigencia ?: LocalDate.now(), habitoDao.obtenerVersiones(anterior.id))
            habitoDao.guardarEdicion(nuevo, versiones, tareasEliminadas, tareasNuevas)
            alTerminar(true)
        }
    }

    fun eliminarHabito(habito: Habito) {
        viewModelScope.launch {
            if (CopiasHabitos.antesDe(MotivoCopia.BORRAR)) habitoDao.eliminarHabitoCompleto(habito)
        }
    }

    /** Versiones de definición de un hábito (para mostrar historial en UI). */
    fun obtenerVersionesHabito(habitoId: Long): kotlinx.coroutines.flow.Flow<List<HabitoVersion>> =
        kotlinx.coroutines.flow.flow { emit(habitoDao.obtenerVersiones(habitoId)) }

    /** Devuelve la versión de definición vigente en [fecha] (la última cuyo fechaInicio <= fecha). */
    suspend fun obtenerVersionActivaEn(habitoId: Long, fecha: LocalDate): HabitoVersion? {
        val versiones = habitoDao.obtenerVersiones(habitoId) // ordenadas ASC por fechaInicio
        return versiones.filter { !it.fechaInicio.isAfter(fecha) }.maxByOrNull { it.fechaInicio }
    }

    // Una pausa con fecha pasada quita días ya evaluados: antes, copia
    private suspend fun puedeCambiarPausa(fecha: LocalDate) =
        !fecha.isBefore(LocalDate.now()) || CopiasHabitos.antesDe(MotivoCopia.PAUSA)

    fun pausarHabito(habito: Habito, fechaInicio: LocalDate) {
        viewModelScope.launch {
            if (!puedeCambiarPausa(fechaInicio)) return@launch
            val pausa = com.example.mistareasapp.data.habits.HabitoPausa(habitoId = habito.id, fechaInicio = fechaInicio, fechaFin = null)
            // Con inicio futuro el hábito no cambia: pasará a pausa cuando llegue la fecha
            if (fechaInicio.isAfter(LocalDate.now())) habitoDao.insertarPausa(pausa)
            else habitoDao.pausar(habito.copy(pausado = true, fechaInicioPausa = fechaInicio, fechaFinPausa = null), pausa)
        }
    }

    fun archivarHabito(habito: Habito) {
        viewModelScope.launch {
            habitoDao.actualizarHabito(habito.copy(archivado = true))
        }
    }

    fun desarchivarHabito(habito: Habito) {
        viewModelScope.launch {
            // Al desarchivar vuelve a estado pausado (no activo)
            habitoDao.actualizarHabito(habito.copy(archivado = false))
        }
    }

    fun despausarHabito(habito: Habito, fechaFin: LocalDate) {
        if (!puedeReanudar(habito.fechaInicioPausa, fechaFin)) return
        viewModelScope.launch {
            if (!puedeCambiarPausa(fechaFin)) return@launch
            val hoy = LocalDate.now()
            val vigente = habitoDao.obtenerPausas(habito.id).pausaEn(hoy)
            val reanudado = habito.copy(pausado = false, fechaFinPausa = fechaFin)
            if (vigente != null && (fechaFin.isAfter(hoy) || vigente.fechaFin != null)) {
                // Con reanudación futura sigue en pausa hasta ese día: solo se le pone fin al periodo
                habitoDao.actualizarPausa(vigente.copy(fechaFin = fechaFin))
                if (!fechaFin.isAfter(hoy)) habitoDao.actualizarHabito(reanudado)
            } else {
                habitoDao.reanudar(reanudado, fechaFin)
            }
        }
    }

    /** Cambia el inicio de una pausa que aún no ha empezado; si la nueva fecha ya llegó, entra en pausa. */
    fun cambiarPausaProgramada(pausa: com.example.mistareasapp.data.habits.HabitoPausa, fechaInicio: LocalDate) {
        viewModelScope.launch {
            if (!puedeCambiarPausa(fechaInicio)) return@launch
            habitoDao.actualizarPausa(pausa.copy(fechaInicio = fechaInicio))
            habitoDao.ponerAlDiaPausas(LocalDate.now())
        }
    }

    fun obtenerHistorialMes(habitoId: Long, mes: YearMonth): Flow<Map<LocalDate, HabitoHistorial?>> {
        val inicio = mes.atDay(1)
        val fin = mes.atEndOfMonth()
        return habitoDao.obtenerHistorialEntreFechasFlow(habitoId, inicio, fin)
            .map { lista ->
                val mapa = lista.associateBy { it.fecha }
                (1..mes.lengthOfMonth()).associate { dia ->
                    mes.atDay(dia) to mapa[mes.atDay(dia)]
                }
            }
    }

    fun obtenerHabitoPorId(habitoId: Long): Flow<Habito?> =
        todosLosHabitos.map { it.firstOrNull { h -> h.id == habitoId } }

    fun obtenerPausasHabitoFlow(habitoId: Long): kotlinx.coroutines.flow.Flow<List<com.example.mistareasapp.data.habits.HabitoPausa>> =
        habitoDao.obtenerPausasFlow(habitoId)

    // --- CRUD CATEGORÍAS ---

    fun insertarCategoriaHabito(categoria: CategoriaHabito) {
        viewModelScope.launch {
            // Al final de la lista: con el mismo orden que otra, las flechas no la moverían
            val orden = (habitoDao.maximoOrdenCategoria() ?: -1) + 1
            habitoDao.insertarCategoria(categoria.copy(orden = orden))
        }
    }

    fun actualizarCategoriaHabito(categoria: CategoriaHabito) {
        viewModelScope.launch { habitoDao.actualizarCategoria(categoria) }
    }

    fun eliminarCategoriaHabito(categoria: CategoriaHabito) {
        viewModelScope.launch { habitoDao.eliminarCategoria(categoria) }
    }

    fun moverHabitoArriba(habito: Habito, habitosCategoria: List<Habito>) {
        val idx = habitosCategoria.indexOfFirst { it.id == habito.id }
        if (idx <= 0) return
        viewModelScope.launch {
            // Normalizar posiciones únicas antes de intercambiar
            habitosCategoria.forEachIndexed { i, h -> habitoDao.actualizarOrdenHabito(h.id, i) }
            habitoDao.actualizarOrdenHabito(habito.id, idx - 1)
            habitoDao.actualizarOrdenHabito(habitosCategoria[idx - 1].id, idx)
        }
    }

    fun moverHabitoAbajo(habito: Habito, habitosCategoria: List<Habito>) {
        val idx = habitosCategoria.indexOfFirst { it.id == habito.id }
        if (idx < 0 || idx >= habitosCategoria.lastIndex) return
        viewModelScope.launch {
            // Normalizar posiciones únicas antes de intercambiar
            habitosCategoria.forEachIndexed { i, h -> habitoDao.actualizarOrdenHabito(h.id, i) }
            habitoDao.actualizarOrdenHabito(habito.id, idx + 1)
            habitoDao.actualizarOrdenHabito(habitosCategoria[idx + 1].id, idx)
        }
    }

    fun moverCategoriaArriba(categoria: CategoriaHabito, todas: List<CategoriaHabito>) {
        val idx = todas.indexOfFirst { it.id == categoria.id }
        if (idx <= 0) return
        val anterior = todas[idx - 1]
        viewModelScope.launch {
            habitoDao.actualizarCategoria(categoria.copy(orden = anterior.orden))
            habitoDao.actualizarCategoria(anterior.copy(orden = categoria.orden))
        }
    }

    fun moverCategoriaAbajo(categoria: CategoriaHabito, todas: List<CategoriaHabito>) {
        val idx = todas.indexOfFirst { it.id == categoria.id }
        if (idx < 0 || idx >= todas.lastIndex) return
        val siguiente = todas[idx + 1]
        viewModelScope.launch {
            habitoDao.actualizarCategoria(categoria.copy(orden = siguiente.orden))
            habitoDao.actualizarCategoria(siguiente.copy(orden = categoria.orden))
        }
    }

    // --- PROGRESO DIARIO ---

    fun cambiarFecha(nuevaFecha: LocalDate) {
        dia.cambiar(nuevaFecha)
    }

    fun incrementarProgreso(habito: Habito) {
        val hoyMarcado = dia.paraMarcar()
        viewModelScope.launch {
            val progresoActual = habitoDao.obtenerProgresoDiario(habito.id, hoyMarcado)
            val nuevoValor = (progresoActual?.valorProgreso ?: 0) + 1
            val estaCompletado = nuevoValor >= habito.vecesPorDia
            val nuevoProgreso = progresoActual?.copy(
                valorProgreso = nuevoValor,
                completado = estaCompletado
            ) ?: HabitoHistorial(
                habitoId = habito.id,
                fecha = hoyMarcado,
                valorProgreso = nuevoValor,
                completado = estaCompletado
            )
            habitoDao.upsertProgreso(nuevoProgreso)
            _refreshTrigger.value = System.currentTimeMillis()
        }
    }

    fun toggleHabitoCompleto(habito: Habito) {
        val hoyMarcado = dia.paraMarcar()
        viewModelScope.launch {
            // Releer del DB para evitar estado desactualizado con pulsaciones rápidas
            val progreso = habitoDao.obtenerProgresoDiario(habito.id, hoyMarcado)
            val yaEstabaCompletado = progreso?.completado ?: false
            val nuevoProgreso = progreso?.copy(
                completado = !yaEstabaCompletado,
                valorProgreso = if (!yaEstabaCompletado) habito.vecesPorDia else 0
            ) ?: HabitoHistorial(
                habitoId = habito.id,
                fecha = hoyMarcado,
                valorProgreso = if (!yaEstabaCompletado) habito.vecesPorDia else 0,
                completado = !yaEstabaCompletado
            )
            habitoDao.upsertProgreso(nuevoProgreso)
            _refreshTrigger.value = System.currentTimeMillis()
        }
    }

    fun registrarCumplimientoTareas(
        habito: Habito,
        estadoTareas: Map<Long, Boolean>,
        fecha: LocalDate? = null
    ) {
        val diaMarcado = fecha ?: dia.paraMarcar()
        viewModelScope.launch {
            val progresoActual = habitoDao.obtenerProgresoDiario(habito.id, diaMarcado)
            // Guardar estado individual de cada tarea para esta fecha
            habitoDao.eliminarTareasHistorialPorFecha(habito.id, diaMarcado)
            val historialTareas = estadoTareas.map { (tareaId, completada) ->
                TareaHabitoHistorial(tareaId = tareaId, habitoId = habito.id, fecha = diaMarcado, completada = completada)
            }
            habitoDao.upsertTareasHistorial(historialTareas)

            // Guardar progreso agregado en HabitoHistorial
            val tareasCumplidasCount = estadoTareas.values.count { it }
            val totalTareasDefinidas = estadoTareas.size.coerceAtLeast(1)
            val minimoRequerido = when (habito.criterioCumplimientoTareas) {
                CriterioCumplimientoTareas.TODAS -> totalTareasDefinidas
                CriterioCumplimientoTareas.PARCIAL -> habito.minimoTareasCumplimiento ?: totalTareasDefinidas
            }
            val estaCompletado = tareasCumplidasCount >= minimoRequerido
            val nuevoProgreso = progresoActual?.copy(
                valorProgreso = tareasCumplidasCount,
                completado = estaCompletado
            ) ?: HabitoHistorial(
                habitoId = habito.id,
                fecha = diaMarcado,
                valorProgreso = tareasCumplidasCount,
                completado = estaCompletado
            )
            habitoDao.upsertProgreso(nuevoProgreso)
            _refreshTrigger.value = System.currentTimeMillis()
        }
    }

    fun obtenerEstadoTareasPorFecha(habitoId: Long, fecha: LocalDate): kotlinx.coroutines.flow.Flow<List<TareaHabitoHistorial>> =
        habitoDao.obtenerTareasHistorialPorFechaFlow(habitoId, fecha)

    fun registrarLimiteMaximo(habito: Habito, valorDecimal: Double, fecha: LocalDate? = null) {
        val diaMarcado = fecha ?: dia.paraMarcar()
        viewModelScope.launch {
            val progresoActual = habitoDao.obtenerProgresoDiario(habito.id, diaMarcado)
            val limiteMaximo = habito.limiteMaximo ?: 0.0
            val nuevoTotal = (progresoActual?.valorProgresoDecimal ?: 0.0) + valorDecimal
            val estaCompletado = nuevoTotal <= limiteMaximo
            val nuevoProgreso = progresoActual?.copy(
                valorProgresoDecimal = nuevoTotal,
                valorProgreso = nuevoTotal.toInt(),
                completado = estaCompletado
            ) ?: HabitoHistorial(
                habitoId = habito.id,
                fecha = diaMarcado,
                valorProgreso = nuevoTotal.toInt(),
                valorProgresoDecimal = nuevoTotal,
                completado = estaCompletado
            )
            habitoDao.upsertProgreso(nuevoProgreso)
            _refreshTrigger.value = System.currentTimeMillis()
        }
    }

    fun registrarCumplimientoCuantitativo(habito: Habito, cantidad: Int, fecha: LocalDate? = null) {
        val diaMarcado = fecha ?: dia.paraMarcar()
        viewModelScope.launch {
            val progresoActual = habitoDao.obtenerProgresoDiario(habito.id, diaMarcado)
            val objetivoFinal = habito.objetivoValor ?: habito.vecesPorDia
            val estaCompletado = cantidad >= objetivoFinal
            val nuevoProgreso = progresoActual?.copy(
                valorProgreso = cantidad,
                completado = estaCompletado
            ) ?: HabitoHistorial(
                habitoId = habito.id,
                fecha = diaMarcado,
                valorProgreso = cantidad,
                completado = estaCompletado
            )
            habitoDao.upsertProgreso(nuevoProgreso)
            _refreshTrigger.value = System.currentTimeMillis()
        }
    }

    fun toggleHabitoCompletoEnFecha(habito: Habito, fecha: LocalDate) {
        viewModelScope.launch {
            val progresoEnFecha = habitoDao.obtenerProgresoDiario(habito.id, fecha)
            val yaCompletado = progresoEnFecha?.completado ?: false
            val nuevoProgreso = progresoEnFecha?.copy(
                completado = !yaCompletado,
                valorProgreso = if (!yaCompletado) (habito.objetivoValor ?: habito.vecesPorDia) else 0
            ) ?: HabitoHistorial(
                habitoId = habito.id,
                fecha = fecha,
                valorProgreso = if (!yaCompletado) (habito.objetivoValor ?: habito.vecesPorDia) else 0,
                completado = !yaCompletado
            )
            habitoDao.upsertProgreso(nuevoProgreso)
            _refreshTrigger.value = System.currentTimeMillis()
        }
    }

    fun establecerTotalLimiteMaximo(habito: Habito, totalDecimal: Double, fecha: LocalDate? = null) {
        val diaMarcado = fecha ?: dia.paraMarcar()
        viewModelScope.launch {
            val progresoActual = habitoDao.obtenerProgresoDiario(habito.id, diaMarcado)
            val limiteMaximo = habito.limiteMaximo ?: 0.0
            val estaCompletado = totalDecimal <= limiteMaximo
            val nuevoProgreso = progresoActual?.copy(
                valorProgresoDecimal = totalDecimal,
                valorProgreso = totalDecimal.toInt(),
                completado = estaCompletado
            ) ?: HabitoHistorial(
                habitoId = habito.id,
                fecha = diaMarcado,
                valorProgresoDecimal = totalDecimal,
                valorProgreso = totalDecimal.toInt(),
                completado = estaCompletado
            )
            habitoDao.upsertProgreso(nuevoProgreso)
            _refreshTrigger.value = System.currentTimeMillis()
        }
    }

    fun eliminarRegistroDia(habitoId: Long, fecha: LocalDate? = null) {
        val diaMarcado = fecha ?: dia.paraMarcar()
        viewModelScope.launch {
            habitoDao.obtenerProgresoDiario(habitoId, diaMarcado)?.let { habitoDao.eliminarProgreso(it) }
            _refreshTrigger.value = System.currentTimeMillis()
        }
    }

    fun obtenerTareasDeHabito(habitoId: Long) = habitoDao.obtenerTareasDeHabito(habitoId)

    fun actualizarTareaHabito(tarea: TareaHabito) {
        viewModelScope.launch { habitoDao.actualizarTareaHabito(tarea) }
    }

    fun eliminarTareaHabito(tarea: TareaHabito) {
        viewModelScope.launch { habitoDao.eliminarTareaHabito(tarea) }
    }

    fun insertarTareaHabito(tarea: TareaHabito) {
        viewModelScope.launch { habitoDao.insertarTareaHabito(tarea) }
    }

    fun eliminarPausa(habito: Habito, pausa: com.example.mistareasapp.data.habits.HabitoPausa) {
        if (!puedeBorrarPausa(habito, pausa)) return
        viewModelScope.launch {
            if (CopiasHabitos.antesDe(MotivoCopia.PAUSA)) habitoDao.eliminarPausaPorId(pausa.id)
        }
    }

    // --- DATOS PARA PANTALLA CÁLCULOS ---

    data class DatoCalculo(
        val habito: Habito,
        val porcentaje: Float,
        val diasVidaEfectivos: Int,
        // Peso efectivo ya con decaimiento aplicado para hábitos pausados.
        // Para activos = min(dve,180)*dificultad. Para pausados decae linealmente a 0 en 180 días.
        val pesoEfectivo: Long
    )

    // Incluye activos Y pausados: un hábito pausado congela su % histórico en el momento de la pausa
    // y sigue contribuyendo al % general con peso decreciente (llega a 0 a los 180 días de pausado).
    val datosCalculos: StateFlow<List<DatoCalculo>> = combine(
        todosLosHabitos,
        habitoDao.observarCambiosHistorial(),
        dia.hoy
    ) { habitos, _, hoy ->
        habitos
            // Excluir hábitos sin ningún periodo histórico completado todavía (su único periodo está en curso)
            .filter { habito -> !habito.fechaInicio.isAfter(periodoHistoricoFin(habito.frecuencia)) }
            .mapNotNull { habito ->
                val pct = calcularPorcentajeHistorico(habito)
                val dva = diasVidaEfectivos(habito)
                val pesoBase = (minOf(dva, 180) * habito.dificultad).toLong()
                val pesoEfectivo: Long = pesoConPausa(pesoBase, habito, hoy)
                // Excluir hábitos pausados cuyo peso ha llegado a 0 (más de 180 días pausados)
                if (pesoEfectivo <= 0L && habito.pausado) null
                else DatoCalculo(habito, pct, dva, pesoEfectivo)
            }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    // % general ponderado incluyendo activos y pausados, para la barra de Vista Hoy.
    val porcentajeGeneralConPausados: StateFlow<Float> = datosCalculos.map { datos ->
        val pesoTotal = datos.sumOf { it.pesoEfectivo }
        if (pesoTotal > 0)
            (datos.sumOf { it.porcentaje.toDouble() * it.pesoEfectivo } / pesoTotal).toFloat()
        else 0f
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), 0f)

    // --- CÁLCULO DE ESTADÍSTICAS ---

    private suspend fun calcularEstadisticas(fechas: List<LocalDate>, habito: Habito?): EstadisticasHabito {
        val hoy = LocalDate.now()
        val lunes = hoy.with(DayOfWeek.MONDAY)
        val primerDiaMes = hoy.withDayOfMonth(1)
        val primerDiaAno = hoy.withDayOfYear(1)

        // Racha y % histórico salen de la MISMA fuente (obtenerDesgloseHistorico): un periodo
        // cuenta para la racha solo si está cerrado (no en curso) y llegó a >=100% del objetivo.
        val desglose = if (habito != null) obtenerDesgloseHistorico(habito) else null
        val pctHistorico = if (desglose != null) (desglose.completados / 100f).coerceIn(0f, 1f) else 0f
        val (rachaActual, mejorRacha) = calcularRachaDesdeLista(desglose?.cumplidoPorPeriodo ?: emptyList())

        val frecuencia = habito?.frecuencia ?: FrecuenciaHabito.DIARIA

        val completadosSemana: Int
        val diasEnSemana: Int
        val completadosMes: Int
        val diasEnMes: Int
        val completadosAno: Int
        val diasEnAno: Int

        when (frecuencia) {
            FrecuenciaHabito.DIARIA -> {
                completadosSemana = fechas.count { !it.isBefore(lunes) && !it.isAfter(hoy) }
                diasEnSemana = (ChronoUnit.DAYS.between(lunes, hoy) + 1).toInt().coerceAtLeast(1)
                completadosMes = fechas.count { !it.isBefore(primerDiaMes) && !it.isAfter(hoy) }
                diasEnMes = hoy.dayOfMonth
                completadosAno = fechas.count { !it.isBefore(primerDiaAno) && !it.isAfter(hoy) }
                diasEnAno = hoy.dayOfYear
            }
            FrecuenciaHabito.SEMANAL -> {
                val semanasConMarca = fechas.map { it.with(DayOfWeek.MONDAY) }.toSortedSet()
                val semanaActual = lunes
                completadosSemana = if (semanasConMarca.contains(semanaActual)) 1 else 0
                diasEnSemana = 1
                val mesesConMarca = semanasConMarca.filter { !it.isBefore(primerDiaMes) && !it.isAfter(hoy) }.size
                completadosMes = mesesConMarca
                diasEnMes = (ChronoUnit.WEEKS.between(primerDiaMes.with(DayOfWeek.MONDAY), hoy.with(DayOfWeek.MONDAY)) + 1).toInt().coerceAtLeast(1)
                completadosAno = semanasConMarca.filter { !it.isBefore(primerDiaAno.with(DayOfWeek.MONDAY)) && !it.isAfter(hoy) }.size
                diasEnAno = (ChronoUnit.WEEKS.between(primerDiaAno.with(DayOfWeek.MONDAY), hoy.with(DayOfWeek.MONDAY)) + 1).toInt().coerceAtLeast(1)
            }
            FrecuenciaHabito.MENSUAL -> {
                val mesesConMarca = fechas.map { it.withDayOfMonth(1) }.toSortedSet()
                val mesActual = hoy.withDayOfMonth(1)
                completadosSemana = if (mesesConMarca.contains(mesActual)) 1 else 0
                diasEnSemana = 1
                completadosMes = completadosSemana
                diasEnMes = 1
                completadosAno = mesesConMarca.filter { !it.isBefore(primerDiaAno.withDayOfMonth(1)) && !it.isAfter(mesActual) }.size
                diasEnAno = (ChronoUnit.MONTHS.between(primerDiaAno.withDayOfMonth(1), mesActual) + 1).toInt().coerceAtLeast(1)
            }
        }

        return EstadisticasHabito(
            rachaActual = rachaActual,
            mejorRacha = mejorRacha,
            totalCompletados = fechas.size,
            completadosSemana = completadosSemana,
            diasEnSemana = diasEnSemana,
            completadosMes = completadosMes,
            diasEnMes = diasEnMes,
            completadosAno = completadosAno,
            diasEnAno = diasEnAno,
            porcentajeHistorico = pctHistorico
        )
    }

    /**
     * Deriva racha actual y mejor racha de la lista cronológica de periodos cerrados
     * ([DesgloseData.cumplidoPorPeriodo]). El periodo en curso NUNCA está en esta lista
     * (obtenerDesgloseHistorico ya la acota a periodoHistoricoFin), y un periodo solo
     * cuenta como "cumplido" si llegó a >=100% de su objetivo.
     */
    private fun calcularRachaDesdeLista(cumplidoPorPeriodo: List<Boolean>): Pair<Int, Int> {
        if (cumplidoPorPeriodo.isEmpty()) return Pair(0, 0)
        var actual = 0
        for (i in cumplidoPorPeriodo.indices.reversed()) {
            if (cumplidoPorPeriodo[i]) actual++ else break
        }
        var mejor = 0
        var racha = 0
        cumplidoPorPeriodo.forEach { cumplido ->
            if (cumplido) { racha++; if (racha > mejor) mejor = racha } else racha = 0
        }
        return Pair(actual, mejor)
    }

    // --- HELPERS DE PAUSA Y DÍAS EFECTIVOS ---

    /** Comprueba si [fecha] cae dentro de algún periodo de pausa de la lista precoargada. */
    private fun esFechaPausada(pausas: List<com.example.mistareasapp.data.habits.HabitoPausa>, fecha: LocalDate): Boolean =
        pausas.any { p ->
            !fecha.isBefore(p.fechaInicio) &&
            (if (p.fechaFin != null) fecha.isBefore(p.fechaFin) else true)
        }

    /**
     * Fin del horizonte histórico: el último día del periodo ANTERIOR al actual.
     * Garantiza que el periodo en curso no contamina el porcentaje histórico.
     */
    /** true si el hábito ya tiene al menos un periodo histórico completado (su periodo en curso no cuenta). */
    fun habitoTienePeriodoCompletado(habito: Habito): Boolean =
        !habito.fechaInicio.isAfter(periodoHistoricoFin(habito.frecuencia))

    private fun periodoHistoricoFin(frecuencia: FrecuenciaHabito): LocalDate {
        val hoy = LocalDate.now()
        return when (frecuencia) {
            FrecuenciaHabito.DIARIA  -> hoy.minusDays(1)
            FrecuenciaHabito.SEMANAL -> hoy.with(DayOfWeek.MONDAY).minusDays(1)
            FrecuenciaHabito.MENSUAL -> hoy.withDayOfMonth(1).minusDays(1)
        }
    }

    private suspend fun diasVidaEfectivos(habito: Habito): Int {
        val pausas = habitoDao.obtenerPausas(habito.id)
        val fin = periodoHistoricoFin(habito.frecuencia)
        if (habito.fechaInicio.isAfter(fin)) return 1
        var count = 0
        var d = habito.fechaInicio
        while (!d.isAfter(fin)) {
            if (!esFechaPausada(pausas, d)) count++
            d = d.plusDays(1)
        }
        return count.coerceAtLeast(1)
    }

    // --- PORCENTAJE HISTÓRICO (con versionado de definición) ---

    /**
     * Calcula el % de cumplimiento histórico delegando en [obtenerDesgloseHistorico]
     * para garantizar que la tarjeta y el desglose muestren siempre el mismo valor.
     */
    private suspend fun calcularPorcentajeHistorico(habito: Habito): Float {
        val fin   = periodoHistoricoFin(habito.frecuencia)
        val inicio = habito.fechaInicio
        if (inicio.isAfter(fin)) return 0f
        val desglose = obtenerDesgloseHistorico(habito)
        // El porcentaje histórico acumulado siempre se topa al 100% (PROPORCIONAL_SIN_TOPE solo aplica por periodo individual)
        return (desglose.completados / 100f).coerceIn(0f, 1f)
    }

    /**
     * Calcula (progreso, objetivo) para un sub-período usando la definición
     * de una versión concreta. Usado tanto para % histórico como para el pie mensual.
     */
    fun calcularProgresoObjPorVersion(
        v: HabitoVersion,
        inicio: LocalDate,
        fin: LocalDate,
        completados: Int,
        totalValor: Int,
        isFechaPausada: (LocalDate) -> Boolean = { false }
    ): Pair<Double, Double> {
        val esCuant = v.tipoObjetivo == TipoObjetivoHabito.CUANTITATIVO
        val diasSet = v.diasSemanaSet()

        return when (v.frecuencia) {
            FrecuenciaHabito.DIARIA -> {
                val totalDias = ChronoUnit.DAYS.between(inicio, fin).toInt() + 1
                val diasAplica = (0 until totalDias).count { i ->
                    val d = inicio.plusDays(i.toLong())
                    (diasSet == null || d.dayOfWeek in diasSet) && !isFechaPausada(d)
                }
                if (esCuant) Pair(totalValor.toDouble(), ((v.objetivoValor ?: v.vecesPorDia) * diasAplica).toDouble())
                else Pair(completados.toDouble(), diasAplica.toDouble())
            }
            FrecuenciaHabito.SEMANAL -> {
                // Cuenta semanas que tienen al menos un día activo (no pausado)
                var semanas = 0
                var lunes = inicio.with(DayOfWeek.MONDAY)
                val ultimoLunes = fin.with(DayOfWeek.MONDAY)
                while (!lunes.isAfter(ultimoLunes)) {
                    val s = if (lunes.isBefore(inicio)) inicio else lunes
                    val e = if (lunes.plusDays(6).isAfter(fin)) fin else lunes.plusDays(6)
                    var d = s
                    while (!d.isAfter(e)) {
                        if (!isFechaPausada(d)) { semanas++; break }
                        d = d.plusDays(1)
                    }
                    lunes = lunes.plusWeeks(1)
                }
                if (esCuant) Pair(totalValor.toDouble(), ((v.objetivoValor ?: v.vecesPorDia) * semanas).toDouble())
                else Pair(completados.toDouble(), (v.vecesPorDia * semanas).toDouble())
            }
            FrecuenciaHabito.MENSUAL -> {
                var mes = YearMonth.from(inicio); val mesFin = YearMonth.from(fin); var obj = 0.0
                while (!mes.isAfter(mesFin)) {
                    val d1 = if (mes.atDay(1).isBefore(inicio)) inicio else mes.atDay(1)
                    val d2 = if (mes.atEndOfMonth().isAfter(fin)) fin else mes.atEndOfMonth()
                    val diasActivosMes = (0 until ChronoUnit.DAYS.between(d1, d2).toInt() + 1)
                        .count { i -> !isFechaPausada(d1.plusDays(i.toLong())) }
                    if (diasActivosMes > 0) {
                        obj += when {
                            v.objetivoPorcentajeDias != null -> kotlin.math.ceil(diasActivosMes * v.objetivoPorcentajeDias!! / 100.0)
                            esCuant -> (v.objetivoValor ?: v.vecesPorDia).toDouble()
                            else -> v.vecesPorDia.toDouble()
                        }
                    }
                    mes = mes.plusMonths(1)
                }
                Pair(if (esCuant) totalValor.toDouble() else completados.toDouble(), obj)
            }
        }
    }

    /**
     * Versiones activas de un hábito, expuesto como Flow para la UI.
     */
    fun obtenerVersionesHabitoFlow(habitoId: Long): kotlinx.coroutines.flow.Flow<List<HabitoVersion>> =
        kotlinx.coroutines.flow.flow { emit(habitoDao.obtenerVersiones(habitoId)) }

    /**
     * Calcula el pie de la vista mensual con versionado y descuento de pausas.
     */
    suspend fun calcularPieMensualVersionado(
        habito: Habito,
        mesSeleccionado: YearMonth,
        historialMes: Map<LocalDate, HabitoHistorial?>,
        hoy: LocalDate
    ): PieMensualData {
        val diasEnMes = mesSeleccionado.lengthOfMonth()
        val esMesActual = mesSeleccionado == YearMonth.from(hoy)
        val limiteHoy = if (esMesActual) hoy else mesSeleccionado.atEndOfMonth()
        val esCuant = habito.tipoObjetivo == TipoObjetivoHabito.CUANTITATIVO

        // Rama especial para LIMITE_MAXIMO
        if (habito.tipoObjetivo == TipoObjetivoHabito.LIMITE_MAXIMO) {
            val limiteBase = habito.limiteMaximo ?: 0.0
            val diasTotalesMes = mesSeleccionado.lengthOfMonth()
            val primerDiaMes = mesSeleccionado.atDay(1)
            val d1 = if (habito.fechaInicio.isAfter(primerDiaMes)) habito.fechaInicio else primerDiaMes
            val diasActivosMes = (mesSeleccionado.lengthOfMonth() - d1.dayOfMonth + 1).coerceAtLeast(1)
            val limiteProporcional = if (d1 > primerDiaMes) limiteBase * diasActivosMes / diasTotalesMes else limiteBase
            val acum = historialMes.values.filterNotNull().sumOf { it.valorProgresoDecimal }
            val pctTramo = calcularPorcentajeLimite(acum, limiteProporcional, habito.tramosLimite)
            val unidad = habito.unidad ?: "uds"
            val etiqueta = when (habito.frecuencia) {
                FrecuenciaHabito.DIARIA -> "Acumulado día"
                FrecuenciaHabito.SEMANAL -> "Acumulado semana"
                FrecuenciaHabito.MENSUAL -> "Acumulado mes (límite proporcional)"
            }
            return PieMensualData(
                progreso = acum.toInt(),
                objetivo = limiteProporcional.toInt().coerceAtLeast(1),
                unidad = unidad,
                etiqueta = etiqueta,
                progresoDecimal = acum,
                objetivoDecimal = limiteProporcional,
                pctTramo = pctTramo
            )
        }

        val pausas = habitoDao.obtenerPausas(habito.id)
        fun diaPausado(fecha: LocalDate): Boolean = esFechaPausada(pausas, fecha)
        fun diasActivosMes(): Int {
            var c = 0; var d = mesSeleccionado.atDay(1)
            while (!d.isAfter(limiteHoy)) { if (!diaPausado(d)) c++; d = d.plusDays(1) }
            return c
        }
        fun semanasActivasMes(): Int {
            val primerDia = mesSeleccionado.atDay(1); val ultimoDia = mesSeleccionado.atEndOfMonth()
            var lunes = primerDia.with(DayOfWeek.MONDAY); var count = 0
            while (!lunes.isAfter(ultimoDia)) {
                val dom = lunes.plusDays(6)
                val s = if (lunes.isBefore(primerDia)) primerDia else lunes
                val e = if (dom.isAfter(limiteHoy)) limiteHoy else dom
                if (!s.isAfter(e)) {
                    var d = s; var act = false
                    while (!d.isAfter(e)) { if (!diaPausado(d)) { act = true; break }; d = d.plusDays(1) }
                    if (act) count++
                }
                lunes = lunes.plusWeeks(1)
            }
            return count
        }

        val versiones = habitoDao.obtenerVersiones(habito.id).ifEmpty { listOf(habito.toVersion(habito.fechaInicio)) }
        val versionPrincipal = versiones.lastOrNull { !it.fechaInicio.isAfter(mesSeleccionado.atDay(1)) } ?: versiones.first()

        var totalProgreso = 0.0; var totalObjetivo = 0.0

        for (i in versiones.indices) {
            val v = versiones[i]
            val tDes = maxOf(v.fechaInicio, mesSeleccionado.atDay(1))
            val tHas = if (i + 1 < versiones.size) minOf(versiones[i + 1].fechaInicio.minusDays(1), limiteHoy) else limiteHoy
            if (tDes.isAfter(tHas)) continue

            val histT = historialMes.entries.filter { !it.key.isBefore(tDes) && !it.key.isAfter(tHas) }
            val cT = histT.count { it.value?.completado == true }
            val vT = histT.sumOf { it.value?.valorProgreso ?: 0 }

            var diasActT = 0; var d = tDes
            while (!d.isAfter(tHas)) { if (!diaPausado(d)) diasActT++; d = d.plusDays(1) }
            // Semanas con al menos un día activo (no pausado) en el tramo
            var semActT = 0
            var lunes = tDes.with(DayOfWeek.MONDAY)
            val ultimoLunes = tHas.with(DayOfWeek.MONDAY)
            while (!lunes.isAfter(ultimoLunes)) {
                val s = if (lunes.isBefore(tDes)) tDes else lunes
                val e = if (lunes.plusDays(6).isAfter(tHas)) tHas else lunes.plusDays(6)
                var dd = s
                while (!dd.isAfter(e)) {
                    if (!diaPausado(dd)) { semActT++; break }
                    dd = dd.plusDays(1)
                }
                lunes = lunes.plusWeeks(1)
            }

            val objT = when (v.frecuencia) {
                FrecuenciaHabito.DIARIA -> if (esCuant) (v.objetivoValor ?: v.vecesPorDia) * diasActT else diasActT
                FrecuenciaHabito.SEMANAL -> (if (esCuant) v.objetivoValor ?: v.vecesPorDia else v.vecesPorDia) * semActT
                FrecuenciaHabito.MENSUAL -> when {
                    v.objetivoPorcentajeDias != null -> kotlin.math.ceil(diasActT * v.objetivoPorcentajeDias!! / 100.0).toInt()
                    diasActT == 0 -> 0
                    else -> if (esCuant) v.objetivoValor ?: v.vecesPorDia else minOf(v.vecesPorDia, diasActT)
                }
            }
            totalProgreso += if (esCuant) vT else cT
            totalObjetivo += objT
        }

        val progreso = totalProgreso.toInt()
        val objetivo = totalObjetivo.toInt().coerceAtLeast(1)
        val unidad = when {
            esCuant -> habito.unidad ?: "uds"
            versionPrincipal.objetivoPorcentajeDias != null -> "días objetivo"
            else -> "días"
        }
        val etiqueta = when (habito.frecuencia) {
            FrecuenciaHabito.SEMANAL -> "${semanasActivasMes()} sem × ${versionPrincipal.vecesPorDia} veces"
            FrecuenciaHabito.MENSUAL -> if (versionPrincipal.objetivoPorcentajeDias != null)
                "${versionPrincipal.objetivoPorcentajeDias}% de ${diasActivosMes()} días activos" else "Objetivo mensual"
            FrecuenciaHabito.DIARIA -> "Días cumplidos"
        }
        return PieMensualData(progreso, objetivo, unidad, etiqueta)
    }

    data class PieMensualData(
        val progreso: Int,
        val objetivo: Int,
        val unidad: String,
        val etiqueta: String,
        val progresoDecimal: Double? = null,
        val objetivoDecimal: Double? = null,
        val pctTramo: Int? = null
    )

    /**
     * Desglose de cumplimiento por periodo.
     * @param completados para BINARIO = periodos al 100%; para PROPORCIONAL = media % (0-100)
     * @param total para BINARIO = periodos totales; para PROPORCIONAL = 100
     * @param periodosCompletados cuántos periodos se completaron: para BINARIO = completados; para PROPORCIONAL = suma de las fracciones cumplidas de cada periodo
     * @param periodosTotal total de periodos activos evaluados
     */
    data class DesgloseData(
        val completados: Int,
        val total: Int,
        val unidadPeriodo: String,
        val esBinario: Boolean,
        val periodosCompletados: Float = 0f,  // Permite decimales para cálculos con promedio
        val periodosTotal: Int = 0,
        /** Conteo exacto de periodos con cumplimiento >=100% (mismo criterio que la racha). */
        val periodosAl100: Int = 0,
        /** Lista cronológica de periodos evaluados: true si ese periodo llegó a >=100% del objetivo. Única fuente para % histórico y racha. */
        val cumplidoPorPeriodo: List<Boolean> = emptyList()
    )

    suspend fun obtenerDesgloseHistorico(habito: Habito): DesgloseData {
        val fin    = periodoHistoricoFin(habito.frecuencia)
        val inicio = habito.fechaInicio
        val label  = periodLabel(habito)

        // Rama especial para Límite Máximo
        if (habito.tipoObjetivo == TipoObjetivoHabito.LIMITE_MAXIMO) {
            if (inicio.isAfter(fin)) return DesgloseData(0, 100, label, false, 0f, 0, 0, emptyList())
            val pausas   = habitoDao.obtenerPausas(habito.id)
            val historial = habitoDao.obtenerHistorialEntreFechas(habito.id, inicio, fin)
                .groupBy { it.fecha }.values.map { it.maxByOrNull { e -> e.id }!! }
            val versiones = habitoDao.obtenerVersiones(habito.id).ifEmpty { listOf(habito.toVersion(inicio)) }
            fun versionPara(fecha: LocalDate) = versiones.vigenteEn(fecha)

            val sumaPctFinal: Double
            val periodosTotales: Int
            val cumplidos = mutableListOf<Boolean>()

            when (habito.frecuencia) {
                FrecuenciaHabito.DIARIA -> {
                    val totalDias = ChronoUnit.DAYS.between(inicio, fin).toInt() + 1
                    val diasActivos = (0 until totalDias).map { inicio.plusDays(it.toLong()) }
                        .filter { d -> !esFechaPausada(pausas, d) }
                    periodosTotales = diasActivos.size
                    var suma = 0.0
                    diasActivos.forEach { d ->
                        val v = versionPara(d)
                        val limite = v.limiteMaximo ?: habito.limiteMaximo ?: 0.0
                        val tramos = v.tramosLimite ?: habito.tramosLimite
                        val valor = historial.firstOrNull { it.fecha == d }?.valorProgresoDecimal ?: 0.0
                        val pct = calcularPorcentajeLimite(valor, limite, tramos)
                        suma += pct / 100.0
                        cumplidos.add(pct >= 100)
                    }
                    sumaPctFinal = suma
                }
                FrecuenciaHabito.SEMANAL -> {
                    val semanas = mutableListOf<LocalDate>()
                    var lunes = inicio.with(DayOfWeek.MONDAY)
                    while (!lunes.isAfter(fin)) {
                        val s = if (lunes.isBefore(inicio)) inicio else lunes
                        val e = if (lunes.plusDays(6).isAfter(fin)) fin else lunes.plusDays(6)
                        var d = s; var hayActivo = false
                        while (!d.isAfter(e)) { if (!esFechaPausada(pausas, d)) { hayActivo = true; break }; d = d.plusDays(1) }
                        if (hayActivo) semanas.add(lunes)
                        lunes = lunes.plusWeeks(1)
                    }
                    periodosTotales = semanas.size
                    var suma = 0.0
                    semanas.forEach { lun ->
                        val v = versionPara(lun)
                        val s = if (lun.isBefore(inicio)) inicio else lun
                        val e = if (lun.plusDays(6).isAfter(fin)) fin else lun.plusDays(6)
                        val valorAcum = historial.filter { !it.fecha.isBefore(s) && !it.fecha.isAfter(e) }.sumOf { it.valorProgresoDecimal }
                        val limite = v.limiteMaximo ?: habito.limiteMaximo ?: 0.0
                        val tramos = v.tramosLimite ?: habito.tramosLimite
                        val pct = calcularPorcentajeLimite(valorAcum, limite, tramos)
                        suma += pct / 100.0
                        cumplidos.add(pct >= 100)
                    }
                    sumaPctFinal = suma
                }
                FrecuenciaHabito.MENSUAL -> {
                    val meses = mutableListOf<YearMonth>()
                    var mes = YearMonth.from(inicio); val mesFin = YearMonth.from(fin)
                    while (!mes.isAfter(mesFin)) {
                        val d1 = if (mes.atDay(1).isBefore(inicio)) inicio else mes.atDay(1)
                        val d2 = if (mes.atEndOfMonth().isAfter(fin)) fin else mes.atEndOfMonth()
                        val activos = (0 until ChronoUnit.DAYS.between(d1, d2).toInt() + 1)
                            .count { i -> !esFechaPausada(pausas, d1.plusDays(i.toLong())) }
                        if (activos > 0) meses.add(mes)
                        mes = mes.plusMonths(1)
                    }
                    periodosTotales = meses.size
                    var suma = 0.0
                    meses.forEach { m ->
                        val d1 = if (m.atDay(1).isBefore(inicio)) inicio else m.atDay(1)
                        val d2 = if (m.atEndOfMonth().isAfter(fin)) fin else m.atEndOfMonth()
                        val v = versionPara(d1)
                        val valorAcum = historial.filter { !it.fecha.isBefore(d1) && !it.fecha.isAfter(d2) }.sumOf { it.valorProgresoDecimal }
                        val limiteBase = v.limiteMaximo ?: habito.limiteMaximo ?: 0.0
                        // Prorrateo si el mes es parcial (primer mes con inicio a mitad)
                        val diasActivosMes = (0 until ChronoUnit.DAYS.between(d1, d2).toInt() + 1)
                            .count { i -> !esFechaPausada(pausas, d1.plusDays(i.toLong())) }
                        val diasTotalesMes = m.lengthOfMonth()
                        val limite = if (d1 > m.atDay(1)) limiteBase * diasActivosMes / diasTotalesMes else limiteBase
                        val tramos = v.tramosLimite ?: habito.tramosLimite
                        val pct = calcularPorcentajeLimite(valorAcum, limite, tramos)
                        suma += pct / 100.0
                        cumplidos.add(pct >= 100)
                    }
                    sumaPctFinal = suma
                }
            }
            val mediaBruta = if (periodosTotales > 0) sumaPctFinal / periodosTotales else 0.0
            val media = kotlin.math.round(mediaBruta * 100).toInt()
            return DesgloseData(media, 100, label, false, sumaPctFinal.toFloat(), periodosTotales, cumplidos.count { it }, cumplidos)
        }

        val esBinario = habito.tipoMedicion == TipoMedicion.BINARIO
        val isCuant   = habito.tipoObjetivo == TipoObjetivoHabito.CUANTITATIVO

        if (inicio.isAfter(fin)) return DesgloseData(0, 0, label, esBinario, 0f, 0, 0, emptyList())

        val pausas   = habitoDao.obtenerPausas(habito.id)
        val historial = habitoDao.obtenerHistorialEntreFechas(habito.id, inicio, fin)
            .groupBy { it.fecha }.values.map { it.maxByOrNull { e -> e.id }!! }
        val versiones = habitoDao.obtenerVersiones(habito.id).ifEmpty { listOf(habito.toVersion(inicio)) }

        // Versión vigente al inicio de un periodo atómico
        fun versionPara(fecha: LocalDate) =
            versiones.vigenteEn(fecha)

        return when (habito.frecuencia) {

            FrecuenciaHabito.DIARIA -> {
                val diasSet = habito.diasSemanaSet()
                val totalDias = ChronoUnit.DAYS.between(inicio, fin).toInt() + 1
                val diasActivos = (0 until totalDias)
                    .map { inicio.plusDays(it.toLong()) }
                    .filter { d -> !esFechaPausada(pausas, d) && (diasSet == null || d.dayOfWeek in diasSet) }

                if (esBinario) {
                    val cumplidos = diasActivos.map { d ->
                        val v   = versionPara(d)
                        val h   = historial.firstOrNull { it.fecha == d }
                        if (isCuant) {
                            val obj = v.objetivoValor ?: v.vecesPorDia
                            (h?.valorProgreso ?: 0) >= obj
                        } else h?.completado == true
                    }
                    val completos = cumplidos.count { it }
                    val porcentaje = if (diasActivos.isNotEmpty())
                        kotlin.math.round(completos.toFloat() / diasActivos.size * 100).toInt() else 0
                    DesgloseData(porcentaje, diasActivos.size, label, true, completos.toFloat(), diasActivos.size, completos, cumplidos)
                } else {
                    val sinTope = habito.tipoMedicion == TipoMedicion.PROPORCIONAL_SIN_TOPE
                    var sumaPct = 0.0
                    val cumplidos = mutableListOf<Boolean>()
                    diasActivos.forEach { d ->
                        val v   = versionPara(d)
                        val h   = historial.firstOrNull { it.fecha == d }
                        val obj = if (isCuant) (v.objetivoValor ?: v.vecesPorDia) else 1
                        val pct = if (isCuant && obj > 0) (h?.valorProgreso ?: 0).toDouble() / obj
                                  else if (h?.completado == true) 1.0 else 0.0
                        val pctFinal = if (sinTope) pct.coerceAtLeast(0.0) else pct.coerceIn(0.0, 1.0)
                        sumaPct += pctFinal
                        cumplidos.add(pct >= 1.0 - 1e-9)
                    }
                    val mediaBruta = if (diasActivos.isNotEmpty()) sumaPct / diasActivos.size else 0.0
                    val media = kotlin.math.round(mediaBruta * 100).toInt()
                    val periodosCompletadosConDecimal = (mediaBruta * diasActivos.size).toFloat()
                    DesgloseData(media, 100, label, false, periodosCompletadosConDecimal, diasActivos.size, cumplidos.count { it }, cumplidos)
                }
            }

            FrecuenciaHabito.SEMANAL -> {
                val semanas = mutableListOf<LocalDate>()
                var lunes = inicio.with(DayOfWeek.MONDAY)
                while (!lunes.isAfter(fin)) {
                    val s = if (lunes.isBefore(inicio)) inicio else lunes
                    val e = if (lunes.plusDays(6).isAfter(fin)) fin else lunes.plusDays(6)
                    var d = s; var hayActivo = false
                    while (!d.isAfter(e)) { if (!esFechaPausada(pausas, d)) { hayActivo = true; break }; d = d.plusDays(1) }
                    if (hayActivo) semanas.add(lunes)
                    lunes = lunes.plusWeeks(1)
                }

                if (esBinario) {
                    val cumplidos = semanas.map { lun ->
                        val v   = versionPara(lun)
                        val s   = if (lun.isBefore(inicio)) inicio else lun
                        val e   = if (lun.plusDays(6).isAfter(fin)) fin else lun.plusDays(6)
                        val hs  = historial.filter { !it.fecha.isBefore(s) && !it.fecha.isAfter(e) }
                        val obj = if (isCuant) v.objetivoValor ?: v.vecesPorDia else v.vecesPorDia
                        val prog = if (isCuant) hs.sumOf { it.valorProgreso } else hs.count { it.completado }
                        prog >= obj
                    }
                    val completas = cumplidos.count { it }
                    val porcentaje = if (semanas.isNotEmpty())
                        kotlin.math.round(completas.toFloat() / semanas.size * 100).toInt() else 0
                    DesgloseData(porcentaje, semanas.size, label, true, completas.toFloat(), semanas.size, completas, cumplidos)
                } else {
                    val sinTope = habito.tipoMedicion == TipoMedicion.PROPORCIONAL_SIN_TOPE
                    var sumaPct = 0.0
                    val cumplidos = mutableListOf<Boolean>()
                    semanas.forEach { lun ->
                        val v   = versionPara(lun)
                        val s   = if (lun.isBefore(inicio)) inicio else lun
                        val e   = if (lun.plusDays(6).isAfter(fin)) fin else lun.plusDays(6)
                        val hs  = historial.filter { !it.fecha.isBefore(s) && !it.fecha.isAfter(e) }
                        val obj = if (isCuant) (v.objetivoValor ?: v.vecesPorDia) else v.vecesPorDia
                        val prog = if (isCuant) hs.sumOf { it.valorProgreso } else hs.count { it.completado }
                        val pctFinal = if (obj > 0) {
                            val r = prog.toDouble() / obj
                            if (sinTope) r.coerceAtLeast(0.0) else r.coerceIn(0.0, 1.0)
                        } else 0.0
                        sumaPct += pctFinal
                        cumplidos.add(pctFinal >= 1.0 - 1e-9)
                    }
                    val mediaBruta = if (semanas.isNotEmpty()) sumaPct / semanas.size else 0.0
                    val media = kotlin.math.round(mediaBruta * 100).toInt()
                    val periodosCompletadosConDecimal = (mediaBruta * semanas.size).toFloat()
                    DesgloseData(media, 100, label, false, periodosCompletadosConDecimal, semanas.size, cumplidos.count { it }, cumplidos)
                }
            }

            FrecuenciaHabito.MENSUAL -> {
                val meses = mutableListOf<YearMonth>()
                var mes = YearMonth.from(inicio); val mesFin = YearMonth.from(fin)
                while (!mes.isAfter(mesFin)) {
                    val d1 = if (mes.atDay(1).isBefore(inicio)) inicio else mes.atDay(1)
                    val d2 = if (mes.atEndOfMonth().isAfter(fin)) fin else mes.atEndOfMonth()
                    val activos = (0 until ChronoUnit.DAYS.between(d1, d2).toInt() + 1)
                        .count { i -> !esFechaPausada(pausas, d1.plusDays(i.toLong())) }
                    if (activos > 0) meses.add(mes)
                    mes = mes.plusMonths(1)
                }

                if (esBinario) {
                    val cumplidos = meses.map { m ->
                        val d1 = if (m.atDay(1).isBefore(inicio)) inicio else m.atDay(1)
                        val d2 = if (m.atEndOfMonth().isAfter(fin)) fin else m.atEndOfMonth()
                        val v  = versionPara(d1)
                        val hs = historial.filter { !it.fecha.isBefore(d1) && !it.fecha.isAfter(d2) }
                        val diasAct = (0 until ChronoUnit.DAYS.between(d1, d2).toInt() + 1)
                            .count { i -> !esFechaPausada(pausas, d1.plusDays(i.toLong())) }
                        val obj = when {
                            v.objetivoPorcentajeDias != null ->
                                kotlin.math.ceil(diasAct * v.objetivoPorcentajeDias!! / 100.0).toInt()
                            isCuant -> v.objetivoValor ?: v.vecesPorDia
                            else -> v.vecesPorDia
                        }
                        val prog = if (isCuant) hs.sumOf { it.valorProgreso } else hs.count { it.completado }
                        prog >= obj
                    }
                    val completos = cumplidos.count { it }
                    val porcentaje = if (meses.isNotEmpty())
                        kotlin.math.round(completos.toFloat() / meses.size * 100).toInt() else 0
                    DesgloseData(porcentaje, meses.size, label, true, completos.toFloat(), meses.size, completos, cumplidos)
                } else {
                    val sinTope = habito.tipoMedicion == TipoMedicion.PROPORCIONAL_SIN_TOPE
                    var sumaPct = 0.0
                    val cumplidos = mutableListOf<Boolean>()
                    meses.forEach { m ->
                        val d1 = if (m.atDay(1).isBefore(inicio)) inicio else m.atDay(1)
                        val d2 = if (m.atEndOfMonth().isAfter(fin)) fin else m.atEndOfMonth()
                        val v  = versionPara(d1)
                        val hs = historial.filter { !it.fecha.isBefore(d1) && !it.fecha.isAfter(d2) }
                        val diasAct = (0 until ChronoUnit.DAYS.between(d1, d2).toInt() + 1)
                            .count { i -> !esFechaPausada(pausas, d1.plusDays(i.toLong())) }
                        val obj = when {
                            v.objetivoPorcentajeDias != null ->
                                kotlin.math.ceil(diasAct * v.objetivoPorcentajeDias!! / 100.0).toInt()
                            isCuant -> v.objetivoValor ?: v.vecesPorDia
                            else -> v.vecesPorDia
                        }
                        val prog = if (isCuant) hs.sumOf { it.valorProgreso } else hs.count { it.completado }
                        val pctFinal = if (obj > 0) {
                            val r = prog.toDouble() / obj
                            if (sinTope) r.coerceAtLeast(0.0) else r.coerceIn(0.0, 1.0)
                        } else 0.0
                        sumaPct += pctFinal
                        cumplidos.add(pctFinal >= 1.0 - 1e-9)
                    }
                    val mediaBruta = if (meses.isNotEmpty()) sumaPct / meses.size else 0.0
                    val media = kotlin.math.round(mediaBruta * 100).toInt()
                    val periodosCompletadosConDecimal = (mediaBruta * meses.size).toFloat()
                    DesgloseData(media, 100, label, false, periodosCompletadosConDecimal, meses.size, cumplidos.count { it }, cumplidos)
                }
            }
        }
    }

    /**
     * Recopila datos del hábito y genera un PDF de informe. Devuelve el URI compartible.
     */
    suspend fun generarInformePdf(
        context: android.content.Context,
        habito: Habito,
        categorias: List<com.example.mistareasapp.data.habits.CategoriaHabito>
    ): android.net.Uri {
        val categoriaNombre = categorias.firstOrNull { it.id == habito.categoriaId }?.nombre
        val versiones = habitoDao.obtenerVersiones(habito.id)
        // Eliminar versiones consecutivas con la misma definición efectiva
        val versionesFiltradas = versiones.fold(mutableListOf<com.example.mistareasapp.data.habits.HabitoVersion>()) { acc, v ->
            val prev = acc.lastOrNull()
            if (prev == null || prev.tipoObjetivo != v.tipoObjetivo ||
                prev.limiteMaximo != v.limiteMaximo || prev.vecesPorDia != v.vecesPorDia ||
                prev.objetivoValor != v.objetivoValor || prev.objetivoPorcentajeDias != v.objetivoPorcentajeDias ||
                prev.tramosLimite != v.tramosLimite
            ) acc.also { it.add(v) }
            else acc
        }
        val pausas = habitoDao.obtenerPausas(habito.id)
        val historial = habitoDao.obtenerHistorialEntreFechas(habito.id, habito.fechaInicio, LocalDate.now())
            .sortedBy { it.fecha }
        val pctHistorico = calcularPorcentajeHistorico(habito)
        val desglose = obtenerDesgloseHistorico(habito)
        val fechasCompletadas = historial.filter { it.completado }.map { it.fecha }
        val stats = calcularEstadisticas(fechasCompletadas, habito)

        val labelPeriodo = periodLabel(habito)
        val esBinarioHist = habito.tipoObjetivo != com.example.mistareasapp.data.habits.TipoObjetivoHabito.LIMITE_MAXIMO &&
            habito.tipoMedicion == com.example.mistareasapp.data.habits.TipoMedicion.BINARIO

        // Dos números distintos que responden preguntas distintas (ver CALCULOS_PORCENTAJE.md §9):
        // - periodosAl100: conteo BINARIO, cuántos periodos llegaron exactamente a >=100% (mismo criterio que la racha).
        // - periodosCompletados: SUMA de cumplimiento relativo por periodo (equivalente), solo informativa cuando no es binario.
        val desgloseTexto = buildString {
            append("Periodos activos evaluados: ${desglose.periodosTotal} $labelPeriodo.\n")
            append("Completados (cumplieron el objetivo al 100% o más): ${desglose.periodosAl100} de ${desglose.periodosTotal} $labelPeriodo.\n")
            append("(Este es un conteo binario: un periodo cuenta como 1 si llegó al 100%, 0 en caso contrario. Es el mismo criterio que se usa para calcular la racha.)\n")
            if (!esBinarioHist) {
                append("Suma de fracciones (cumplimiento de cada periodo): ${"%.2f".format(desglose.periodosCompletados)} de ${desglose.periodosTotal} $labelPeriodo.\n")
                append("(Esta suma no cuenta periodos enteros: es la suma de cuánto se cumplió cada periodo respecto a su objetivo, por eso puede tener decimales.)\n")
            }
            append("Media de cumplimiento por periodo: ${desglose.completados}%.\n")
            if (esBinarioHist)
                append("Tipo medición BINARIO: cada periodo puntúa 0% o 100%.\n")
            if (habito.tipoMedicion == com.example.mistareasapp.data.habits.TipoMedicion.PROPORCIONAL_SIN_TOPE)
                append("Tipo medición SIN TOPE: el valor por periodo puede superar 100%.\n")
            append("% histórico final: ${(pctHistorico * 100).toInt()}%.")
        }

        val (mesProg, mesObj, anioComp, anioTot) = when (habito.frecuencia) {
            FrecuenciaHabito.MENSUAL -> {
                val (p, o) = progresoMesEnCurso(habito, versiones)
                val (ac, at) = mesesCompletadosEnAnio(habito, versiones)
                listOf(p, o, ac, at)
            }
            else -> listOf(stats.completadosMes, stats.diasEnMes, stats.completadosAno, stats.diasEnAno)
        }

        val detallesPdf = calcularDesglosePeriodosParaPdf(habito)

        val hoyPdf = LocalDate.now()
        val locale = java.util.Locale("es")
        val mesEnCursoNombre = hoyPdf.format(java.time.format.DateTimeFormatter.ofPattern("MMMM yyyy", locale))
            .replaceFirstChar { it.uppercase() }
        val anioRangoTexto: String = if (habito.frecuencia == FrecuenciaHabito.MENSUAL) {
            val primerMesAno = maxOf(YearMonth.of(hoyPdf.year, 1), YearMonth.from(habito.fechaInicio))
            val ultimoMesAno = YearMonth.from(periodoHistoricoFin(habito.frecuencia))
            if (primerMesAno.isAfter(ultimoMesAno)) "" else {
                val fmtAbr = java.time.format.DateTimeFormatter.ofPattern("MMM", locale)
                val ini = primerMesAno.atDay(1).format(fmtAbr).replaceFirstChar { it.uppercase() }.trimEnd('.')
                val fin2 = ultimoMesAno.atDay(1).format(fmtAbr).replaceFirstChar { it.uppercase() }.trimEnd('.')
                "$ini–$fin2"
            }
        } else ""

        val data = com.example.mistareasapp.data.habits.PdfInformeData(
            habito = habito,
            categoriaNombre = categoriaNombre,
            versiones = versionesFiltradas,
            versionesCalculo = versiones.ifEmpty { listOf(habito.toVersion(habito.fechaInicio)) },
            pausas = pausas,
            historialCompleto = historial,
            porcentajeHistorico = pctHistorico,
            rachaActual = stats.rachaActual,
            mejorRacha = stats.mejorRacha,
            periodosCompletadosHist = desglose.periodosCompletados,
            periodosTotalHist = desglose.periodosTotal,
            periodosAl100Hist = desglose.periodosAl100,
            esBinarioHist = esBinarioHist,
            mesEnCursoProgreso = mesProg,
            mesEnCursoObjetivo = mesObj,
            anioCompletados = anioComp,
            anioTotal = anioTot,
            desgloseTexto = desgloseTexto,
            detallesPorPeriodo = detallesPdf,
            mesEnCursoNombre = mesEnCursoNombre,
            anioRangoTexto = anioRangoTexto
        )
        return com.example.mistareasapp.data.habits.generarPdfHabito(context, data)
    }

    /** Progreso del mes en curso (parcial): completados vs objetivo del mes completo según la versión vigente. */
    private suspend fun progresoMesEnCurso(
        habito: Habito,
        versiones: List<com.example.mistareasapp.data.habits.HabitoVersion>
    ): Pair<Int, Int> {
        val hoy = LocalDate.now()
        val primerDiaMes = hoy.withDayOfMonth(1)
        val ultimoDiaMes = hoy.withDayOfMonth(hoy.lengthOfMonth())
        val d1 = if (habito.fechaInicio.isAfter(primerDiaMes)) habito.fechaInicio else primerDiaMes
        if (d1.isAfter(hoy)) return Pair(0, 0)
        val pausas = habitoDao.obtenerPausas(habito.id)
        // Objetivo: días activos en el mes COMPLETO (no solo hasta hoy), para que objetivoPorcentajeDias
        // muestre el objetivo real del mes (ej. ceil(31*60/100)=19) en vez del objetivo prorrateado al día de hoy.
        val diasActMesCompleto = (0..ChronoUnit.DAYS.between(d1, ultimoDiaMes).toInt())
            .count { i -> !esFechaPausada(pausas, d1.plusDays(i.toLong())) }
        val versionesFinal = versiones.ifEmpty { listOf(habito.toVersion(d1)) }
        val v = versionesFinal.lastOrNull { !it.fechaInicio.isAfter(d1) } ?: versionesFinal.first()
        val isCuant = habito.tipoObjetivo == TipoObjetivoHabito.CUANTITATIVO
        val obj = when {
            v.objetivoPorcentajeDias != null -> kotlin.math.ceil(diasActMesCompleto * v.objetivoPorcentajeDias!! / 100.0).toInt()
            isCuant -> v.objetivoValor ?: v.vecesPorDia
            else -> v.vecesPorDia
        }
        val hist = habitoDao.obtenerHistorialEntreFechas(habito.id, d1, hoy)
        val prog = if (isCuant) hist.sumOf { it.valorProgreso } else hist.count { it.completado }
        return Pair(prog, obj)
    }

    /** Meses del año en curso (excluido el mes actual, en curso) que cumplieron su objetivo mensual. */
    private suspend fun mesesCompletadosEnAnio(
        habito: Habito,
        versiones: List<com.example.mistareasapp.data.habits.HabitoVersion>
    ): Pair<Int, Int> {
        val hoy = LocalDate.now()
        val finHist = periodoHistoricoFin(habito.frecuencia)
        val primerDiaAnio = hoy.withDayOfYear(1)
        val inicio = if (habito.fechaInicio.isAfter(primerDiaAnio)) habito.fechaInicio else primerDiaAnio
        if (inicio.isAfter(finHist)) return Pair(0, 0)
        val pausas = habitoDao.obtenerPausas(habito.id)
        val historial = habitoDao.obtenerHistorialEntreFechas(habito.id, inicio, finHist)
        val versionesFinal = versiones.ifEmpty { listOf(habito.toVersion(inicio)) }
        fun versionPara(fecha: LocalDate) = versionesFinal.vigenteEn(fecha)
        val isCuant = habito.tipoObjetivo == TipoObjetivoHabito.CUANTITATIVO

        val meses = mutableListOf<YearMonth>()
        var mes = YearMonth.from(inicio); val mesFin = YearMonth.from(finHist)
        while (!mes.isAfter(mesFin)) {
            val d1 = if (mes.atDay(1).isBefore(inicio)) inicio else mes.atDay(1)
            val d2 = if (mes.atEndOfMonth().isAfter(finHist)) finHist else mes.atEndOfMonth()
            val activos = (0..ChronoUnit.DAYS.between(d1, d2).toInt())
                .count { i -> !esFechaPausada(pausas, d1.plusDays(i.toLong())) }
            if (activos > 0) meses.add(mes)
            mes = mes.plusMonths(1)
        }
        val completos = meses.count { m ->
            val d1 = if (m.atDay(1).isBefore(inicio)) inicio else m.atDay(1)
            val d2 = if (m.atEndOfMonth().isAfter(finHist)) finHist else m.atEndOfMonth()
            val v = versionPara(d1)
            val hs = historial.filter { !it.fecha.isBefore(d1) && !it.fecha.isAfter(d2) }
            val diasAct = (0..ChronoUnit.DAYS.between(d1, d2).toInt())
                .count { i -> !esFechaPausada(pausas, d1.plusDays(i.toLong())) }
            val obj = when {
                v.objetivoPorcentajeDias != null -> kotlin.math.ceil(diasAct * v.objetivoPorcentajeDias!! / 100.0).toInt()
                isCuant -> v.objetivoValor ?: v.vecesPorDia
                else -> v.vecesPorDia
            }
            val prog = if (isCuant) hs.sumOf { it.valorProgreso } else hs.count { it.completado }
            prog >= obj
        }
        return Pair(completos, meses.size)
    }

    /**
     * Construye la lista de periodos con progreso/objetivo/% exactos para la tabla del PDF (sección 5).
     * Para DIARIA agrupa por mes para no generar cientos de filas.
     * [pctEfectivo] es el valor exacto (0-100+, Double) usado en el cálculo de la media, sin truncar,
     * para que la suma / n * 100 reproduzca exactamente el % histórico final mostrado en el PDF.
     */
    private suspend fun calcularDesglosePeriodosParaPdf(habito: Habito): List<PeriodoDetalleCalculo> {
        val fin = periodoHistoricoFin(habito.frecuencia)
        val inicio = habito.fechaInicio
        if (inicio.isAfter(fin)) return emptyList()

        val pausas = habitoDao.obtenerPausas(habito.id)
        val historial = habitoDao.obtenerHistorialEntreFechas(habito.id, inicio, fin)
            .groupBy { it.fecha }.values.map { it.maxByOrNull { e -> e.id }!! }
        val versiones = habitoDao.obtenerVersiones(habito.id).ifEmpty { listOf(habito.toVersion(inicio)) }
        fun versionPara(fecha: LocalDate) = versiones.vigenteEn(fecha)

        val isCuant = habito.tipoObjetivo == TipoObjetivoHabito.CUANTITATIVO
        val esLimite = habito.tipoObjetivo == TipoObjetivoHabito.LIMITE_MAXIMO
        val sinTope = habito.tipoMedicion == TipoMedicion.PROPORCIONAL_SIN_TOPE
        val locale = java.util.Locale("es")
        val fmtMes = java.time.format.DateTimeFormatter.ofPattern("MMM yyyy", locale)
        val fmtDia = java.time.format.DateTimeFormatter.ofPattern("dd/MM/yy")
        fun etiquetaMes(m: YearMonth) = m.atDay(1).format(fmtMes).replaceFirstChar { it.uppercase() }.trimEnd('.')
        fun etiquetaSem(lun: LocalDate) = "Sem ${lun.format(fmtDia)}"

        // Cálculo exacto del pctEfectivo (mismo coeficiente que usa obtenerDesgloseHistorico):
        // Para no-límite: pctEfectivo = (prog/obj).coerceIn(0,1) * 100 — o sin tope si sinTope
        // Para límite:    pctEfectivo = calcularPorcentajeLimite(...).toDouble() (ya es int 0-100)
        fun pctExacto(prog: Int, obj: Int): Double =
            if (obj <= 0) 0.0
            else {
                val r = prog.toDouble() / obj
                if (sinTope) r.coerceAtLeast(0.0) * 100.0 else r.coerceIn(0.0, 1.0) * 100.0
            }

        val result = mutableListOf<PeriodoDetalleCalculo>()

        when (habito.frecuencia) {
            FrecuenciaHabito.DIARIA -> {
                // Agrupar por mes para no generar cientos de filas.
                // pctEfectivo del mes = suma(pctFinal_dia) / dias_activos * 100,
                // que es exactamente lo que obtenerDesgloseHistorico acumula día a día.
                val diasSet = habito.diasSemanaSet()
                var mes = YearMonth.from(inicio); val mesFin = YearMonth.from(fin)
                while (!mes.isAfter(mesFin)) {
                    val d1 = if (mes.atDay(1).isBefore(inicio)) inicio else mes.atDay(1)
                    val d2 = if (mes.atEndOfMonth().isAfter(fin)) fin else mes.atEndOfMonth()
                    val diasActivosMes = (0..ChronoUnit.DAYS.between(d1, d2).toInt())
                        .map { d1.plusDays(it.toLong()) }
                        .filter { d -> !esFechaPausada(pausas, d) && (diasSet == null || d.dayOfWeek in diasSet) }
                    if (diasActivosMes.isNotEmpty()) {
                        if (esLimite) {
                            val v = versionPara(d1)
                            val limiteBase = v.limiteMaximo ?: habito.limiteMaximo ?: 0.0
                            val limite = if (d1 > mes.atDay(1)) limiteBase * diasActivosMes.size / mes.lengthOfMonth() else limiteBase
                            val tramos = v.tramosLimite ?: habito.tramosLimite
                            val acum = diasActivosMes.sumOf { d -> historial.firstOrNull { it.fecha == d }?.valorProgresoDecimal ?: 0.0 }
                            val pct = calcularPorcentajeLimite(acum, limite, tramos).toDouble()
                            result.add(PeriodoDetalleCalculo(etiquetaMes(mes), "%.1f".format(acum), "%.1f".format(limite), pct))
                        } else {
                            // Para DIARIA, acumular pctFinal por día igual que en obtenerDesgloseHistorico
                            var sumPctDia = 0.0
                            var completados = 0
                            diasActivosMes.forEach { d ->
                                val v = versionPara(d)
                                val h = historial.firstOrNull { it.fecha == d }
                                val obj = if (isCuant) v.objetivoValor ?: v.vecesPorDia else 1
                                val pct = if (isCuant && obj > 0) (h?.valorProgreso ?: 0).toDouble() / obj
                                          else if (h?.completado == true) 1.0 else 0.0
                                val pctF = if (sinTope) pct.coerceAtLeast(0.0) else pct.coerceIn(0.0, 1.0)
                                sumPctDia += pctF
                                if (pctF >= 1.0 - 1e-9) completados++
                            }
                            val n = diasActivosMes.size
                            val pctEfectivo = if (n > 0) sumPctDia / n * 100.0 else 0.0
                            val progStr = if (isCuant) {
                                val totalVal = diasActivosMes.sumOf { d -> historial.firstOrNull { it.fecha == d }?.valorProgreso ?: 0 }
                                "$totalVal"
                            } else "$completados"
                            result.add(PeriodoDetalleCalculo(etiquetaMes(mes), progStr, "$n", pctEfectivo))
                        }
                    }
                    mes = mes.plusMonths(1)
                }
            }
            FrecuenciaHabito.SEMANAL -> {
                var lunes = inicio.with(DayOfWeek.MONDAY)
                while (!lunes.isAfter(fin)) {
                    val s = if (lunes.isBefore(inicio)) inicio else lunes
                    val e = if (lunes.plusDays(6).isAfter(fin)) fin else lunes.plusDays(6)
                    var d = s; var hayActivo = false
                    while (!d.isAfter(e)) { if (!esFechaPausada(pausas, d)) { hayActivo = true; break }; d = d.plusDays(1) }
                    if (hayActivo) {
                        val v = versionPara(lunes)
                        val hs = historial.filter { !it.fecha.isBefore(s) && !it.fecha.isAfter(e) }
                        if (esLimite) {
                            val limite = v.limiteMaximo ?: habito.limiteMaximo ?: 0.0
                            val tramos = v.tramosLimite ?: habito.tramosLimite
                            val acum = hs.sumOf { it.valorProgresoDecimal }
                            val pct = calcularPorcentajeLimite(acum, limite, tramos).toDouble()
                            result.add(PeriodoDetalleCalculo(etiquetaSem(lunes), "%.1f".format(acum), "%.1f".format(limite), pct))
                        } else {
                            val obj = if (isCuant) v.objetivoValor ?: v.vecesPorDia else v.vecesPorDia
                            val prog = if (isCuant) hs.sumOf { it.valorProgreso } else hs.count { it.completado }
                            result.add(PeriodoDetalleCalculo(etiquetaSem(lunes), "$prog", "$obj", pctExacto(prog, obj)))
                        }
                    }
                    lunes = lunes.plusWeeks(1)
                }
            }
            FrecuenciaHabito.MENSUAL -> {
                var mes = YearMonth.from(inicio); val mesFin = YearMonth.from(fin)
                while (!mes.isAfter(mesFin)) {
                    val d1 = if (mes.atDay(1).isBefore(inicio)) inicio else mes.atDay(1)
                    val d2 = if (mes.atEndOfMonth().isAfter(fin)) fin else mes.atEndOfMonth()
                    val diasAct = (0..ChronoUnit.DAYS.between(d1, d2).toInt())
                        .count { i -> !esFechaPausada(pausas, d1.plusDays(i.toLong())) }
                    if (diasAct > 0) {
                        val v = versionPara(d1)
                        val hs = historial.filter { !it.fecha.isBefore(d1) && !it.fecha.isAfter(d2) }
                        if (esLimite) {
                            val limiteBase = v.limiteMaximo ?: habito.limiteMaximo ?: 0.0
                            val limite = if (d1 > mes.atDay(1)) limiteBase * diasAct / mes.lengthOfMonth() else limiteBase
                            val tramos = v.tramosLimite ?: habito.tramosLimite
                            val acum = hs.sumOf { it.valorProgresoDecimal }
                            val pct = calcularPorcentajeLimite(acum, limite, tramos).toDouble()
                            result.add(PeriodoDetalleCalculo(etiquetaMes(mes), "%.1f".format(acum), "%.1f".format(limite), pct))
                        } else {
                            val obj = when {
                                v.objetivoPorcentajeDias != null -> kotlin.math.ceil(diasAct * v.objetivoPorcentajeDias!! / 100.0).toInt()
                                isCuant -> v.objetivoValor ?: v.vecesPorDia
                                else -> v.vecesPorDia
                            }
                            val prog = if (isCuant) hs.sumOf { it.valorProgreso } else hs.count { it.completado }
                            result.add(PeriodoDetalleCalculo(etiquetaMes(mes), "$prog", "$obj", pctExacto(prog, obj)))
                        }
                    }
                    mes = mes.plusMonths(1)
                }
            }
        }
        return result
    }

    private fun periodLabel(habito: Habito): String = when (habito.frecuencia) {
        FrecuenciaHabito.DIARIA   -> "días"
        FrecuenciaHabito.SEMANAL  -> "semanas"
        FrecuenciaHabito.MENSUAL  -> "meses"
    }

    // --- AUDITORÍA DE CÁLCULOS ---

    data class PeriodoAuditoria(
        val inicio: LocalDate,
        val fin: LocalDate,
        val valorRegistrado: Int,
        val objetivo: Int,
        val porcentaje: Float,  // 0..1+ según tipo medición
        val excluido: Boolean,
        val motivoExclusion: String  // "Pausado", "Periodo en curso", ""
    )

    suspend fun obtenerAuditoriaPorHabito(habito: Habito): List<PeriodoAuditoria> {
        val hoy    = LocalDate.now()
        val finHist = periodoHistoricoFin(habito.frecuencia)
        val inicio = habito.fechaInicio
        val isCuant = habito.tipoObjetivo == TipoObjetivoHabito.CUANTITATIVO
        val sinTope = habito.tipoMedicion == TipoMedicion.PROPORCIONAL_SIN_TOPE

        val pausas   = habitoDao.obtenerPausas(habito.id)
        val histFin  = when (habito.frecuencia) {
            FrecuenciaHabito.DIARIA   -> hoy
            FrecuenciaHabito.SEMANAL  -> hoy.with(DayOfWeek.SUNDAY)
            FrecuenciaHabito.MENSUAL  -> YearMonth.from(hoy).atEndOfMonth()
        }
        val historial = habitoDao.obtenerHistorialEntreFechas(habito.id, inicio, histFin)
            .groupBy { it.fecha }.values.map { it.maxByOrNull { e -> e.id }!! }
        val versiones = habitoDao.obtenerVersiones(habito.id).ifEmpty { listOf(habito.toVersion(inicio)) }

        fun versionPara(fecha: LocalDate) =
            versiones.vigenteEn(fecha)
        fun esPausadoPeriodo(d1: LocalDate, d2: LocalDate): Boolean {
            var d = d1; while (!d.isAfter(d2)) { if (!esFechaPausada(pausas, d)) return false; d = d.plusDays(1) }; return true
        }

        val result = mutableListOf<PeriodoAuditoria>()

        when (habito.frecuencia) {
            FrecuenciaHabito.DIARIA -> {
                val diasSet = habito.diasSemanaSet()
                var d = inicio
                while (!d.isAfter(hoy)) {
                    if (diasSet == null || d.dayOfWeek in diasSet) {
                        val v = versionPara(d)
                        val h = historial.firstOrNull { it.fecha == d }
                        val pausado = esFechaPausada(pausas, d)
                        val enCurso = d.isAfter(finHist)
                        val obj = if (isCuant) (v.objetivoValor ?: v.vecesPorDia) else 1
                        val prog = if (isCuant) (h?.valorProgreso ?: 0) else if (h?.completado == true) 1 else 0
                        val pct = if (pausado || enCurso || obj == 0) 0f
                                  else (prog.toFloat() / obj).let { r -> if (sinTope) r.coerceAtLeast(0f) else r.coerceIn(0f, 1f) }
                        result.add(PeriodoAuditoria(d, d, prog, obj, pct,
                            pausado || enCurso, when { pausado -> "Pausado"; enCurso -> "En curso"; else -> "" }))
                    }
                    d = d.plusDays(1)
                }
            }
            FrecuenciaHabito.SEMANAL -> {
                var lunes = inicio.with(DayOfWeek.MONDAY)
                val lunFin = hoy.with(DayOfWeek.MONDAY)
                while (!lunes.isAfter(lunFin)) {
                    val s = if (lunes.isBefore(inicio)) inicio else lunes
                    val e = lunes.plusDays(6)
                    val v = versionPara(s)
                    val hs = historial.filter { !it.fecha.isBefore(s) && !it.fecha.isAfter(e) }
                    val obj = if (isCuant) (v.objetivoValor ?: v.vecesPorDia) else v.vecesPorDia
                    val prog = if (isCuant) hs.sumOf { it.valorProgreso } else hs.count { it.completado }
                    val pausado = esPausadoPeriodo(s, minOf(e, hoy))
                    val enCurso = lunes.isAfter(finHist)
                    val pct = if (pausado || enCurso || obj == 0) 0f
                              else (prog.toFloat() / obj).let { r -> if (sinTope) r.coerceAtLeast(0f) else r.coerceIn(0f, 1f) }
                    result.add(PeriodoAuditoria(s, e, prog, obj, pct,
                        pausado || enCurso, when { pausado -> "Pausado"; enCurso -> "En curso"; else -> "" }))
                    lunes = lunes.plusWeeks(1)
                }
            }
            FrecuenciaHabito.MENSUAL -> {
                var mes = YearMonth.from(inicio)
                val mesFin = YearMonth.from(hoy)
                while (!mes.isAfter(mesFin)) {
                    val d1 = if (mes.atDay(1).isBefore(inicio)) inicio else mes.atDay(1)
                    val d2 = mes.atEndOfMonth()
                    val v = versionPara(d1)
                    val hs = historial.filter { !it.fecha.isBefore(d1) && !it.fecha.isAfter(d2) }
                    val diasAct = (0 until ChronoUnit.DAYS.between(d1, d2).toInt() + 1)
                        .count { i -> !esFechaPausada(pausas, d1.plusDays(i.toLong())) }
                    val obj = when {
                        v.objetivoPorcentajeDias != null ->
                            kotlin.math.ceil(diasAct * v.objetivoPorcentajeDias!! / 100.0).toInt()
                        isCuant -> v.objetivoValor ?: v.vecesPorDia
                        else -> v.vecesPorDia
                    }
                    val prog = if (isCuant) hs.sumOf { it.valorProgreso } else hs.count { it.completado }
                    val pausado = diasAct == 0
                    val enCurso = mes.isAfter(YearMonth.from(finHist))
                    val pct = if (pausado || enCurso || obj == 0) 0f
                              else (prog.toFloat() / obj).let { r -> if (sinTope) r.coerceAtLeast(0f) else r.coerceIn(0f, 1f) }
                    result.add(PeriodoAuditoria(d1, d2, prog, obj, pct,
                        pausado || enCurso, when { pausado -> "Pausado"; enCurso -> "En curso"; else -> "" }))
                    mes = mes.plusMonths(1)
                }
            }
        }
        return result
    }
}

import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useLugares } from '../hooks/useLugares'
import { buscarLugar } from '../api/lugares'
import { PAISES, PAISES_POR_A2 } from '../data/paises'
import AppLayout from '../components/layout/AppLayout'
import Rail from '../components/layout/Rail'
import SidebarMyTravel from '../components/layout/SidebarMyTravel'
import MapaMundi from '../components/mapa/MapaMundi'
import '../styles/lugares.css'
import '../styles/travel.css'

const HOY = new Date().toISOString().slice(0, 10)
const ANIO_MAX = new Date().getFullYear()
const ANIO_MIN = 1950
const PAISES_ORDENADOS = [...PAISES].sort((a, b) => a[1].localeCompare(b[1], 'es'))
const ETIQUETAS_SUGERIDAS = ['viaje', 'familia', 'trabajo', 'escapada']
const NO_FILL = {
  autoComplete: 'off',
  'data-dashlane-ignore': 'true',
  'data-lpignore': 'true',
  'data-1p-ignore': 'true',
  'data-bwignore': 'true',
}

function detectarPrecision(inicial) {
  if (!inicial) return 'exacta'
  if (inicial._keepPrecision) return inicial._keepPrecision
  if (inicial.fecha_visita) return 'exacta'
  if (inicial.anio != null) return 'anio'
  return 'sin_fecha'
}

// ── Formulario de búsqueda y lugar ──────────────────────────────────────────

function LugarForm({ inicial, onGuardar, onCancelar, cargando, errorMsg, onGuardarYSiguiente }) {
  const isEdicion = Boolean(inicial?.id)

  const [lugarSeleccionado, setLugarSeleccionado] = useState(
    inicial?.pais_codigo
      ? {
          nombre:     inicial.nombre || '',
          pais_codigo: inicial.pais_codigo,
          pais_nombre: inicial.pais_nombre || '',
          lat:         inicial.lat ?? null,
          lon:         inicial.lon ?? inicial.lng ?? null,
          display:     [inicial.nombre, inicial.pais_nombre].filter(Boolean).join(' · '),
        }
      : null
  )
  const [busqueda,     setBusqueda]     = useState('')
  const [resultados,   setResultados]   = useState([])
  const [buscando,     setBuscando]     = useState(false)
  const [errorBusq,    setErrorBusq]    = useState(null)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [idxActivo,    setIdxActivo]    = useState(-1)
  const [manualAbierto, setManualAbierto] = useState(false)

  // Precisión de fecha: 'exacta' | 'anio' | 'sin_fecha'
  const [precision, setPrecision] = useState(() => detectarPrecision(inicial))
  const [fechaInput, setFechaInput] = useState(() => {
    if (inicial?._keepFechaInput) return inicial._keepFechaInput
    if (inicial?.fecha_visita) return inicial.fecha_visita
    return HOY
  })
  const [anioInput, setAnioInput] = useState(() => {
    if (inicial?._keepAnioInput) return inicial._keepAnioInput
    if (inicial?.anio != null) return inicial.anio.toString()
    return ANIO_MAX.toString()
  })

  const [etiqueta, setEtiqueta] = useState(inicial?._keepEtiqueta || inicial?.etiqueta || '')
  const [notas,    setNotas]    = useState(inicial?.notas || '')

  const [paisManual, setPaisManual] = useState(inicial?.pais_codigo || '')
  const [latManual,  setLatManual]  = useState(inicial?.lat?.toString() || '')
  const [lngManual,  setLngManual]  = useState((inicial?.lng ?? inicial?.lon)?.toString() || '')

  const inputRef    = useRef(null)
  const listRef     = useRef(null)
  const debounceRef = useRef(null)
  const abortRef    = useRef(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  useEffect(() => {
    if (lugarSeleccionado) return
    clearTimeout(debounceRef.current)
    if (busqueda.length < 2) { setResultados([]); setDropdownOpen(false); return }

    debounceRef.current = setTimeout(async () => {
      setBuscando(true)
      setErrorBusq(null)
      if (abortRef.current) abortRef.current = false
      let cancelado = false
      abortRef.current = () => { cancelado = true }
      try {
        const data = await buscarLugar(busqueda)
        if (!cancelado) {
          setResultados(data || [])
          setDropdownOpen(true)
          setIdxActivo(-1)
        }
      } catch {
        if (!cancelado) {
          setErrorBusq('La búsqueda no está disponible. Puedes introducir los datos a mano.')
          setResultados([])
          setDropdownOpen(false)
        }
      } finally {
        if (!cancelado) setBuscando(false)
      }
    }, 300)

    return () => {
      clearTimeout(debounceRef.current)
      if (abortRef.current) abortRef.current()
    }
  }, [busqueda, lugarSeleccionado])

  function seleccionarResultado(r) {
    setLugarSeleccionado(r)
    setBusqueda('')
    setResultados([])
    setDropdownOpen(false)
    setIdxActivo(-1)
    setPaisManual(r.pais_codigo)
    setLatManual(r.lat?.toString() || '')
    setLngManual(r.lon?.toString() || '')
  }

  function limpiarSeleccion() {
    setLugarSeleccionado(null)
    setBusqueda('')
    setTimeout(() => inputRef.current?.focus(), 50)
  }

  function handleKeyDown(e) {
    if (!dropdownOpen || resultados.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setIdxActivo(i => Math.min(i + 1, resultados.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setIdxActivo(i => Math.max(i - 1, -1))
    } else if (e.key === 'Enter' && idxActivo >= 0) {
      e.preventDefault()
      seleccionarResultado(resultados[idxActivo])
    } else if (e.key === 'Escape') {
      setDropdownOpen(false)
      setIdxActivo(-1)
    }
  }

  function buildBody() {
    const lugarFinal = lugarSeleccionado || null
    const pais_codigo = lugarFinal ? lugarFinal.pais_codigo : (paisManual || '')
    const pais_nombre = lugarFinal
      ? lugarFinal.pais_nombre
      : (PAISES_POR_A2[paisManual]?.nombre || paisManual)
    const nombre = lugarFinal ? lugarFinal.nombre : busqueda.trim()
    const lat = lugarFinal
      ? lugarFinal.lat
      : (latManual ? parseFloat(latManual) : null)
    const lng = lugarFinal
      ? lugarFinal.lon
      : (lngManual ? parseFloat(lngManual) : null)

    let fecha_visita = null
    let anio = null
    if (precision === 'exacta') {
      fecha_visita = fechaInput || null
      anio = fecha_visita ? parseInt(fecha_visita.substring(0, 4), 10) : null
    } else if (precision === 'anio') {
      anio = anioInput ? parseInt(anioInput, 10) : null
    }

    return {
      nombre, pais_codigo, pais_nombre, lat, lng,
      fecha_visita, anio,
      etiqueta: etiqueta.trim() || null,
      notas: notas.trim() || null,
    }
  }

  function validar() {
    const lugarFinal = lugarSeleccionado
    const pais = lugarFinal ? lugarFinal.pais_codigo : paisManual
    const nombre = lugarFinal ? lugarFinal.nombre : busqueda.trim()
    if (!nombre) return 'Selecciona o escribe un lugar'
    if (!pais) return 'Selecciona un país'
    if (precision === 'exacta') {
      if (!fechaInput) return 'Indica la fecha de visita'
      if (fechaInput > HOY) return 'La fecha de visita no puede ser futura'
    }
    if (precision === 'anio') {
      if (!anioInput) return 'Indica el año de visita'
      const a = parseInt(anioInput, 10)
      if (isNaN(a) || a < 1900 || a > ANIO_MAX) return `El año debe estar entre 1900 y ${ANIO_MAX}`
    }
    if (latManual && (parseFloat(latManual) < -90 || parseFloat(latManual) > 90))
      return 'La latitud debe estar entre -90 y 90'
    if (lngManual && (parseFloat(lngManual) < -180 || parseFloat(lngManual) > 180))
      return 'La longitud debe estar entre -180 y 180'
    return null
  }

  async function handleSubmit(e, siguienteTambien = false) {
    e.preventDefault()
    const err = validar()
    if (err) return
    if (siguienteTambien) {
      onGuardarYSiguiente(buildBody(), { precision, fechaInput, anioInput, etiqueta })
    } else {
      onGuardar(buildBody())
    }
  }

  const errorValidacion = validar()

  return (
    <form onSubmit={handleSubmit} className="lugar-modal" noValidate {...NO_FILL}>
      <h2 className="lugar-modal-titulo">
        {isEdicion ? 'Editar lugar' : 'Añadir lugar'}
      </h2>

      {errorMsg && <p className="lugar-modal-error">{errorMsg}</p>}

      {/* ── Búsqueda de lugar ── */}
      <div className="lugar-modal-campo">
        <label className="lugar-modal-label" htmlFor="lf-buscar">Buscar lugar *</label>

        {lugarSeleccionado ? (
          <div className="lf-seleccionado">
            <span className="material-icons" aria-hidden="true">location_on</span>
            <div className="lf-seleccionado-info">
              <p className="lf-seleccionado-nombre">{lugarSeleccionado.nombre}</p>
              <p className="lf-seleccionado-pais">{lugarSeleccionado.pais_nombre}</p>
            </div>
            <button
              type="button"
              className="lf-seleccionado-cambiar"
              onClick={limpiarSeleccion}
              aria-label="Cambiar lugar"
            >
              Cambiar
            </button>
          </div>
        ) : (
          <div className="lf-buscar-wrap" role="combobox" aria-expanded={dropdownOpen} aria-haspopup="listbox">
            <div className="lf-buscar-input-row">
              <span className="material-icons lf-buscar-icono" aria-hidden="true">search</span>
              <input
                ref={inputRef}
                id="lf-buscar"
                className="lugar-modal-input lf-buscar-input"
                value={busqueda}
                onChange={e => { setBusqueda(e.target.value); setLugarSeleccionado(null) }}
                onKeyDown={handleKeyDown}
                onFocus={() => resultados.length > 0 && setDropdownOpen(true)}
                onBlur={() => setTimeout(() => setDropdownOpen(false), 150)}
                placeholder="Nombre del lugar, ciudad o punto de interés…"
                aria-autocomplete="list"
                aria-controls="lf-resultados"
                {...NO_FILL}
              />
              {buscando && <span className="lf-buscar-spinner" aria-hidden="true" />}
            </div>

            {errorBusq && <p className="lf-buscar-error">{errorBusq}</p>}

            {dropdownOpen && resultados.length > 0 && (
              <ul
                id="lf-resultados"
                ref={listRef}
                className="lf-resultados"
                role="listbox"
                aria-label="Resultados de búsqueda"
              >
                {resultados.map((r, i) => (
                  <li
                    key={i}
                    role="option"
                    aria-selected={i === idxActivo}
                    className={`lf-resultado${i === idxActivo ? ' activo' : ''}`}
                    onMouseDown={() => seleccionarResultado(r)}
                  >
                    <span className="material-icons lf-resultado-icono" aria-hidden="true">place</span>
                    <span className="lf-resultado-texto">{r.display}</span>
                  </li>
                ))}
              </ul>
            )}

            {dropdownOpen && resultados.length === 0 && !buscando && busqueda.length >= 2 && !errorBusq && (
              <p className="lf-sin-resultados">No hemos encontrado ese lugar</p>
            )}
          </div>
        )}
      </div>

      {/* ── Cuándo lo visitaste (3 niveles de precisión) ── */}
      <div className="lugar-modal-campo">
        <label className="lugar-modal-label">Cuándo lo visitaste</label>
        <div className="lf-precision-tabs" role="group" aria-label="Precisión de la fecha">
          {[
            { value: 'exacta',    label: 'Fecha exacta' },
            { value: 'anio',      label: 'Solo el año' },
            { value: 'sin_fecha', label: 'No lo recuerdo' },
          ].map(op => (
            <button
              key={op.value}
              type="button"
              className={`lf-precision-tab${precision === op.value ? ' activo' : ''}`}
              onClick={() => setPrecision(op.value)}
              aria-pressed={precision === op.value}
            >
              {op.label}
            </button>
          ))}
        </div>

        {precision === 'exacta' && (
          <input
            id="lf-fecha"
            type="date"
            className="lugar-modal-input"
            value={fechaInput}
            onChange={e => setFechaInput(e.target.value)}
            max={HOY}
            {...NO_FILL}
          />
        )}

        {precision === 'anio' && (
          <input
            id="lf-anio"
            type="number"
            className="lugar-modal-input"
            value={anioInput}
            onChange={e => setAnioInput(e.target.value)}
            min={1900}
            max={ANIO_MAX}
            placeholder={`Entre 1900 y ${ANIO_MAX}`}
            {...NO_FILL}
          />
        )}
      </div>

      {/* ── Etiqueta ── */}
      <div className="lugar-modal-campo">
        <label className="lugar-modal-label" htmlFor="lf-etiqueta">Etiqueta</label>
        <input
          id="lf-etiqueta"
          className="lugar-modal-input"
          value={etiqueta}
          onChange={e => setEtiqueta(e.target.value)}
          placeholder="Texto libre o elige una sugerencia"
          maxLength={80}
          {...NO_FILL}
        />
        <div className="lf-etiquetas-sugeridas" role="group" aria-label="Sugerencias de etiqueta">
          {ETIQUETAS_SUGERIDAS.map(s => (
            <button
              key={s}
              type="button"
              className={`lf-etiqueta-chip${etiqueta === s ? ' activo' : ''}`}
              onClick={() => setEtiqueta(e => e === s ? '' : s)}
              aria-pressed={etiqueta === s}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* ── Notas ── */}
      <div className="lugar-modal-campo">
        <label className="lugar-modal-label" htmlFor="lf-notas">Notas</label>
        <textarea
          id="lf-notas"
          className="lugar-modal-textarea"
          value={notas}
          onChange={e => setNotas(e.target.value)}
          placeholder="Recuerdos, detalles del viaje…"
          maxLength={1000}
          {...NO_FILL}
        />
      </div>

      {/* ── Datos manuales (plegado) ── */}
      <div className="lf-manual-wrap">
        <button
          type="button"
          className="lf-manual-toggle"
          onClick={() => setManualAbierto(v => !v)}
          aria-expanded={manualAbierto}
        >
          <span className="material-icons" aria-hidden="true">
            {manualAbierto ? 'expand_less' : 'expand_more'}
          </span>
          {manualAbierto ? 'Ocultar datos manuales' : 'Introducir país y coordenadas a mano'}
        </button>

        {manualAbierto && (
          <div className="lf-manual-bloque">
            <div className="lugar-modal-campo">
              <label className="lugar-modal-label" htmlFor="lf-pais">País</label>
              <select
                id="lf-pais"
                className="lugar-modal-select"
                value={paisManual}
                onChange={e => { setPaisManual(e.target.value); setLugarSeleccionado(null) }}
                {...NO_FILL}
              >
                <option value="">— Elige un país —</option>
                {PAISES_ORDENADOS.map(([alpha2, nombre]) => (
                  <option key={alpha2} value={alpha2}>{nombre}</option>
                ))}
              </select>
            </div>
            <div className="lugar-modal-fila">
              <div className="lugar-modal-campo">
                <label className="lugar-modal-label" htmlFor="lf-lat">Latitud</label>
                <input
                  id="lf-lat"
                  type="number"
                  step="any"
                  className="lugar-modal-input"
                  value={latManual}
                  onChange={e => setLatManual(e.target.value)}
                  placeholder="De -90 a 90"
                  min={-90}
                  max={90}
                  {...NO_FILL}
                />
              </div>
              <div className="lugar-modal-campo">
                <label className="lugar-modal-label" htmlFor="lf-lng">Longitud</label>
                <input
                  id="lf-lng"
                  type="number"
                  step="any"
                  className="lugar-modal-input"
                  value={lngManual}
                  onChange={e => setLngManual(e.target.value)}
                  placeholder="De -180 a 180"
                  min={-180}
                  max={180}
                  {...NO_FILL}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Acciones ── */}
      <div className="lugar-modal-acciones">
        <button
          type="button"
          className="lugar-modal-btn lugar-modal-btn--cancelar"
          onClick={onCancelar}
          disabled={cargando}
        >
          Cancelar
        </button>
        {!isEdicion && (
          <button
            type="button"
            className="lugar-modal-btn lugar-modal-btn--secundario"
            disabled={cargando || Boolean(errorValidacion)}
            onClick={e => handleSubmit(e, true)}
          >
            {cargando ? 'Guardando…' : 'Guardar y añadir otro'}
          </button>
        )}
        <button
          type="submit"
          className="lugar-modal-btn lugar-modal-btn--guardar"
          disabled={cargando || Boolean(errorValidacion)}
        >
          {cargando ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  )
}

// ── Helpers de fecha ─────────────────────────────────────────────────────────

function formatFecha(l) {
  if (l.fecha_visita) {
    return new Date(l.fecha_visita + 'T12:00:00').toLocaleDateString('es', {
      year: 'numeric', month: 'short', day: 'numeric',
    })
  }
  if (l.anio != null) return `Año ${l.anio}`
  return 'Sin fecha'
}

function ordenarLugares(lista) {
  return [...lista].sort((a, b) => {
    // Prioridad: fecha_visita > solo_anio > sin_fecha
    const pa = a.fecha_visita ? 2 : (a.anio != null ? 1 : 0)
    const pb = b.fecha_visita ? 2 : (b.anio != null ? 1 : 0)
    if (pa !== pb) return pb - pa
    if (a.fecha_visita && b.fecha_visita) return b.fecha_visita.localeCompare(a.fecha_visita)
    if (a.anio != null && b.anio != null) return b.anio - a.anio
    return a.nombre.localeCompare(b.nombre, 'es')
  })
}

// ── Página MyTravel ──────────────────────────────────────────────────────────

export default function MyTravel() {
  const navigate = useNavigate()
  const location = useLocation()
  const { logout } = useAuth()
  const { lugares, loading, error, recargar, crear, editar, eliminar } = useLugares()

  const [sidebarOpen,  setSidebarOpen]  = useState(false)
  const tab = location.pathname.startsWith('/travel/lista') ? 'lista' : 'mapa'

  const [anioSel,      setAnioSel]      = useState(ANIO_MAX)
  const [playando,     setPlayando]     = useState(false)
  const [formData,     setFormData]     = useState(null)
  const [formCargando, setFormCargando] = useState(false)
  const [formError,    setFormError]    = useState(null)
  const [confirmId,    setConfirmId]    = useState(null)
  const [busqueda,     setBusqueda]     = useState('')
  const [filtroPais,   setFiltroPais]   = useState(null)
  const [filtroSinFecha, setFiltroSinFecha] = useState(false)
  const [etiquetasFiltro, setEtiquetasFiltro] = useState(new Set())
  const [guardadoAviso, setGuardadoAviso] = useState(false)

  const intervalRef = useRef(null)

  useEffect(() => {
    document.title = 'MyTravel'
    try { localStorage.setItem('mtmh_app', 'travel') } catch {}
  }, [])

  // ── Derivados de lugares ───────────────────────────────────────────────────
  const { anioMinDatos, anioMaxDatos, nPaises, nPaisesSinAnio, sliderDesactivado } = useMemo(() => {
    if (lugares.length === 0) {
      return { anioMinDatos: ANIO_MIN, anioMaxDatos: ANIO_MAX, nPaises: 0, nPaisesSinAnio: 0, sliderDesactivado: true }
    }
    const aniosConFecha = lugares.filter(l => l.anio != null).map(l => l.anio)

    // Países con año que ya se han alcanzado con el slider
    const paisesConAnioAlcanzados = new Set(
      lugares.filter(l => l.anio != null && l.anio <= anioSel).map(l => l.pais_codigo)
    )
    // Países cuyos todos los lugares no tienen año
    const todosPaisesConAlgunAnio = new Set(lugares.filter(l => l.anio != null).map(l => l.pais_codigo))
    const todosPaisesSinAnio = new Set(lugares.filter(l => l.anio == null).map(l => l.pais_codigo))
    const paisesPuramenteSinAnio = new Set([...todosPaisesSinAnio].filter(p => !todosPaisesConAlgunAnio.has(p)))

    const paises = new Set([...paisesConAnioAlcanzados, ...paisesPuramenteSinAnio])

    const aniosUnicos = new Set(aniosConFecha)
    const minDatos = aniosConFecha.length > 0 ? Math.min(...aniosConFecha) : ANIO_MAX

    return {
      anioMinDatos:      minDatos,
      anioMaxDatos:      ANIO_MAX,
      nPaises:           paises.size,
      nPaisesSinAnio:    paisesPuramenteSinAnio.size,
      sliderDesactivado: aniosUnicos.size <= 1,
    }
  }, [lugares, anioSel])

  // Etiquetas únicas con contadores
  const etiquetasList = useMemo(() => {
    const mapa = {}
    lugares.forEach(l => {
      if (l.etiqueta) mapa[l.etiqueta] = (mapa[l.etiqueta] || 0) + 1
    })
    return Object.entries(mapa).map(([etiqueta, count]) => ({ etiqueta, count })).sort((a, b) => b.count - a.count)
  }, [lugares])

  // Ajustar año inicial para que nunca sea menor que el mínimo de datos
  useEffect(() => {
    const anios = lugares.filter(l => l.anio != null).map(l => l.anio)
    if (anios.length > 0) {
      const min = Math.min(...anios)
      setAnioSel(prev => Math.max(prev, min))
    }
  }, [lugares])

  // Play/pause
  useEffect(() => {
    if (!playando) { clearInterval(intervalRef.current); return }
    intervalRef.current = setInterval(() => {
      setAnioSel(prev => {
        if (prev >= anioMaxDatos) { setPlayando(false); return anioMaxDatos }
        return prev + 1
      })
    }, 700)
    return () => clearInterval(intervalRef.current)
  }, [playando, anioMaxDatos])

  // ── Filtros de lista ──────────────────────────────────────────────────────
  const lugaresVisibles = useMemo(() => {
    let r = lugares
    if (busqueda) {
      const q = busqueda.toLowerCase()
      r = r.filter(l =>
        l.nombre.toLowerCase().includes(q) ||
        l.pais_nombre.toLowerCase().includes(q) ||
        (l.etiqueta && l.etiqueta.toLowerCase().includes(q))
      )
    }
    if (filtroPais)   r = r.filter(l => l.pais_codigo === filtroPais)
    if (filtroSinFecha) r = r.filter(l => l.anio == null && !l.fecha_visita)
    if (etiquetasFiltro.size > 0) r = r.filter(l => l.etiqueta && etiquetasFiltro.has(l.etiqueta))
    return ordenarLugares(r)
  }, [lugares, busqueda, filtroPais, filtroSinFecha, etiquetasFiltro])

  const paisesUnicos = useMemo(() =>
    [...new Set(lugares.map(l => l.pais_codigo))]
      .map(a2 => ({ alpha2: a2, nombre: PAISES_POR_A2[a2]?.nombre || a2 }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [lugares]
  )

  const haySinFecha = useMemo(() => lugares.some(l => l.anio == null && !l.fecha_visita), [lugares])

  // ── Handlers ─────────────────────────────────────────────────────────────
  function handleToggleEtiqueta(etiqueta) {
    if (etiqueta === null) { setEtiquetasFiltro(new Set()); return }
    setEtiquetasFiltro(prev => {
      const s = new Set(prev)
      s.has(etiqueta) ? s.delete(etiqueta) : s.add(etiqueta)
      return s
    })
  }

  const handlePaisClick = useCallback((alpha2, nombre) => {
    setFormData({ pais_codigo: alpha2, pais_nombre: nombre })
    setFormError(null)
  }, [])

  async function handleGuardar(body) {
    setFormCargando(true); setFormError(null)
    try {
      if (formData?.id) await editar(formData.id, body)
      else await crear(body)
      setFormData(null)
    } catch (e) {
      setFormError(e.response?.data?.error || 'Error al guardar')
    } finally { setFormCargando(false) }
  }

  async function handleGuardarYSiguiente(body, keepState) {
    setFormCargando(true); setFormError(null)
    try {
      await crear(body)
      setGuardadoAviso(true)
      setTimeout(() => setGuardadoAviso(false), 2500)
      setFormData({
        _keepPrecision:  keepState.precision,
        _keepFechaInput: keepState.fechaInput,
        _keepAnioInput:  keepState.anioInput,
        _keepEtiqueta:   keepState.etiqueta,
      })
    } catch (e) {
      setFormError(e.response?.data?.error || 'Error al guardar')
    } finally { setFormCargando(false) }
  }

  async function handleEliminar(id) {
    try { await eliminar(id) } catch {}
    setConfirmId(null)
  }

  function abrirFormulario() {
    setFormData({})
    setFormError(null)
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <AppLayout
      rail={<Rail onMenuOpen={() => setSidebarOpen(true)} />}
      sidebarOpen={sidebarOpen}
      onCloseSidebar={() => setSidebarOpen(false)}
      sidebar={
        <SidebarMyTravel
          etiquetas={etiquetasList}
          etiquetasFiltro={etiquetasFiltro}
          onToggleEtiqueta={etiqueta => { handleToggleEtiqueta(etiqueta); setSidebarOpen(false) }}
          onLogout={logout}
          nLugares={lugares.length}
        />
      }
    >
      <div className="lugares-page">
        {/* ── Aviso guardado ── */}
        {guardadoAviso && (
          <div className="lf-aviso-guardado" role="status" aria-live="polite">
            <span className="material-icons" aria-hidden="true">check_circle</span>
            Lugar guardado
          </div>
        )}

        {/* ── Cabecera ── */}
        <div className="lugares-sticky">
          <header className="lugares-header">
            <div className="lugares-header-title-wrap">
              <span className="material-icons" style={{ color: 'var(--color-on-primary)', fontSize: 20, flexShrink: 0 }} aria-hidden="true">public</span>
              <h1 className="lugares-header-title">MyTravel</h1>
              {nPaises > 0 && (
                <span
                  className="lugares-header-pill"
                  title={nPaisesSinAnio > 0 ? `Incluye ${nPaisesSinAnio} sin año` : undefined}
                  aria-label={
                    nPaisesSinAnio > 0
                      ? `${nPaises} ${nPaises !== 1 ? 'países' : 'país'} hasta ${anioSel}, incluye ${nPaisesSinAnio} sin año`
                      : `${nPaises} ${nPaises !== 1 ? 'países' : 'país'} hasta ${anioSel}`
                  }
                >
                  {nPaises}
                  <span className="lugares-header-pill-unit">
                    &nbsp;{nPaises !== 1 ? 'países' : 'país'}
                    {!sliderDesactivado && ` hasta ${anioSel}`}
                  </span>
                  {nPaisesSinAnio > 0 && (
                    <span className="lugares-header-pill-nota"> · {nPaisesSinAnio} sin año</span>
                  )}
                </span>
              )}
            </div>
            {/* Botón de reproducción (desactivado si slider desactivado) */}
            <button
              className="lugares-header-btn"
              onClick={() => !sliderDesactivado && setPlayando(p => !p)}
              aria-label={playando ? 'Pausar máquina del tiempo' : 'Reproducir máquina del tiempo'}
              title={sliderDesactivado ? 'Añade lugares de otros años para ver la evolución' : (playando ? 'Pausar' : 'Reproducir años')}
              disabled={sliderDesactivado}
              aria-disabled={sliderDesactivado}
            >
              <span className="material-icons" aria-hidden="true">{playando ? 'pause' : 'play_arrow'}</span>
            </button>
          </header>

          {/* ── Tabs Mapa/Lista: solo en móvil (<768px) ── */}
          <nav className="lugares-tabs lugares-tabs--mobile" aria-label="Vistas">
            <button
              className={`lugares-tab-btn${tab === 'mapa' ? ' lugares-tab-btn--activo' : ''}`}
              onClick={() => navigate('/travel')}
              aria-current={tab === 'mapa' ? 'true' : undefined}
            >
              <span className="material-icons" aria-hidden="true">map</span>
              Mapa
            </button>
            <button
              className={`lugares-tab-btn${tab === 'lista' ? ' lugares-tab-btn--activo' : ''}`}
              onClick={() => navigate('/travel/lista')}
              aria-current={tab === 'lista' ? 'true' : undefined}
            >
              <span className="material-icons" aria-hidden="true">list</span>
              Lista
              {lugares.length > 0 && (
                <span className="lugares-header-pill" style={{ marginLeft: '0.25rem' }}>
                  {lugares.length}
                </span>
              )}
            </button>
          </nav>
        </div>

        {/* ── Contenido ── */}
        <div className="lugares-contenido">
          {loading ? (
            <div className="lugares-spinner">Cargando…</div>
          ) : error ? (
            <div className="lugares-spinner" style={{ flexDirection: 'column', gap: '0.5rem' }}>
              <span style={{ color: 'var(--color-danger)' }}>{error}</span>
              <button onClick={recargar} style={{ padding: '0.375rem 0.875rem', background: 'var(--color-primary)', color: 'var(--color-on-primary)', border: 'none', borderRadius: 'var(--r-sm)', cursor: 'pointer', fontSize: '0.875rem' }}>
                Reintentar
              </button>
            </div>
          ) : tab === 'mapa' ? (
            /* ── Mapa ── */
            <div className="mapa-contenedor">
              {lugares.length === 0 ? (
                <div className="mapa-vacio">
                  <span className="material-icons mapa-vacio-icono" aria-hidden="true">travel_explore</span>
                  <p className="mapa-vacio-texto">Aún no has añadido ningún lugar.</p>
                  <button className="mapa-vacio-btn" onClick={abrirFormulario}>
                    <span className="material-icons" aria-hidden="true">add</span>
                    Añadir lugar
                  </button>
                </div>
              ) : (
                <>
                  <MapaMundi lugares={lugares} anioSeleccionado={anioSel} onPaisClick={handlePaisClick} />
                  <div className={`mapa-timeline${sliderDesactivado ? ' mapa-timeline--desactivado' : ''}`}>
                    <button
                      className="mapa-play-btn"
                      onClick={() => !sliderDesactivado && setPlayando(p => !p)}
                      aria-label={playando ? 'Pausar' : 'Reproducir'}
                      disabled={sliderDesactivado}
                    >
                      <span className="material-icons" aria-hidden="true">{playando ? 'pause' : 'play_arrow'}</span>
                    </button>
                    <input
                      type="range"
                      className="mapa-timeline-slider"
                      min={anioMinDatos}
                      max={anioMaxDatos}
                      value={anioSel}
                      onChange={e => { setPlayando(false); setAnioSel(+e.target.value) }}
                      aria-label="Año seleccionado"
                      disabled={sliderDesactivado}
                    />
                    <span className="mapa-timeline-anio" aria-live="polite">{anioSel}</span>
                  </div>
                  {sliderDesactivado && lugares.filter(l => l.anio != null).length > 0 && (
                    <p className="mapa-timeline-hint">Añade lugares de otros años para ver la evolución</p>
                  )}
                  <div className="mapa-leyenda" aria-label="Leyenda del mapa">
                    <div className="mapa-leyenda-item"><div className="mapa-leyenda-dot mapa-leyenda-dot--pendiente" aria-hidden="true" />Sin visitar</div>
                    <div className="mapa-leyenda-item"><div className="mapa-leyenda-dot mapa-leyenda-dot--antes" aria-hidden="true" />Antes de {anioSel}</div>
                    <div className="mapa-leyenda-item"><div className="mapa-leyenda-dot mapa-leyenda-dot--actual" aria-hidden="true" />En {anioSel}</div>
                    {nPaisesSinAnio > 0 && (
                      <div className="mapa-leyenda-item"><div className="mapa-leyenda-dot mapa-leyenda-dot--sin-anio" aria-hidden="true" />Año desconocido</div>
                    )}
                    <div className="mapa-leyenda-item"><div className="mapa-leyenda-dot mapa-leyenda-dot--ciudad" aria-hidden="true" />Coordenadas</div>
                  </div>
                </>
              )}
            </div>
          ) : (
            /* ── Lista ── */
            <div className="lugares-lista-contenedor">
              <div className="lugares-busqueda">
                <span className="material-icons" aria-hidden="true">search</span>
                <input
                  type="search"
                  className="lugares-busqueda-input"
                  placeholder="Buscar lugares…"
                  value={busqueda}
                  onChange={e => setBusqueda(e.target.value)}
                  aria-label="Buscar lugares"
                  {...NO_FILL}
                />
                {busqueda && (
                  <button onClick={() => setBusqueda('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', display: 'flex' }} aria-label="Limpiar búsqueda">
                    <span className="material-icons" style={{ fontSize: 18 }} aria-hidden="true">close</span>
                  </button>
                )}
              </div>

              {(paisesUnicos.length > 1 || haySinFecha) && (
                <div className="lugares-filtros" role="group" aria-label="Filtrar">
                  {paisesUnicos.map(p => (
                    <button
                      key={p.alpha2}
                      className={`lugares-filtro-btn${filtroPais === p.alpha2 ? ' lugares-filtro-btn--activo' : ''}`}
                      onClick={() => { setFiltroPais(filtroPais === p.alpha2 ? null : p.alpha2); setFiltroSinFecha(false) }}
                      aria-pressed={filtroPais === p.alpha2}
                    >
                      {p.nombre}
                    </button>
                  ))}
                  {haySinFecha && (
                    <button
                      className={`lugares-filtro-btn${filtroSinFecha ? ' lugares-filtro-btn--activo' : ''}`}
                      onClick={() => { setFiltroSinFecha(v => !v); setFiltroPais(null) }}
                      aria-pressed={filtroSinFecha}
                    >
                      Sin fecha
                    </button>
                  )}
                </div>
              )}

              {lugaresVisibles.length === 0 ? (
                <div className="lugares-lista-vacia">
                  {lugares.length === 0
                    ? 'Aún no has añadido ningún lugar. Pulsa + para empezar.'
                    : 'No hay lugares que coincidan con los filtros.'}
                </div>
              ) : (
                <ul style={{ listStyle: 'none', margin: 0, padding: 0 }} aria-label="Lista de lugares">
                  {lugaresVisibles.map(l => (
                    <li key={l.id}>
                      {confirmId === l.id ? (
                        <div className="lugar-card" style={{ background: 'var(--color-danger-tint)' }}>
                          <div className="lugar-card-info">
                            <p className="lugar-card-nombre" style={{ color: 'var(--color-danger)' }}>¿Eliminar «{l.nombre}»?</p>
                            <p style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', margin: '0.125rem 0 0' }}>Esta acción no se puede deshacer.</p>
                          </div>
                          <div className="lugar-card-acciones">
                            <button className="lugar-card-btn" onClick={() => setConfirmId(null)} aria-label="Cancelar"><span className="material-icons" aria-hidden="true">close</span></button>
                            <button className="lugar-card-btn lugar-card-btn--danger" onClick={() => handleEliminar(l.id)} aria-label="Confirmar eliminación"><span className="material-icons" aria-hidden="true">delete</span></button>
                          </div>
                        </div>
                      ) : (
                        <div className="lugar-card">
                          <div className="lugar-card-icono" aria-hidden="true">
                            <span className="material-icons">{l.lat != null && l.lng != null ? 'location_on' : 'public'}</span>
                          </div>
                          <div className="lugar-card-info">
                            <p className="lugar-card-nombre">{l.nombre}</p>
                            <div className="lugar-card-meta">
                              <span>{l.pais_nombre}</span>
                              <span className="lugar-card-pill">{formatFecha(l)}</span>
                              {l.etiqueta && <span className="lugar-card-pill" style={{ background: 'var(--color-surface-2)', color: 'var(--color-text-muted)' }}>{l.etiqueta}</span>}
                            </div>
                          </div>
                          <div className="lugar-card-acciones">
                            <button className="lugar-card-btn" onClick={() => { setFormData(l); setFormError(null) }} aria-label={`Editar ${l.nombre}`}><span className="material-icons" aria-hidden="true">edit</span></button>
                            <button className="lugar-card-btn lugar-card-btn--danger" onClick={() => setConfirmId(l.id)} aria-label={`Eliminar ${l.nombre}`}><span className="material-icons" aria-hidden="true">delete_outline</span></button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* ── FAB Añadir lugar ── */}
        <button
          className="t-fab travel-fab"
          onClick={abrirFormulario}
          aria-label="Añadir lugar"
          title="Añadir lugar"
        >
          <span className="material-icons" aria-hidden="true">add</span>
          <span className="travel-fab-label" aria-hidden="true">Añadir lugar</span>
        </button>

        {/* ── Modal de formulario ── */}
        {formData !== null && (
          <div
            className="lugar-modal-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={formData.id ? 'Editar lugar' : 'Añadir lugar'}
            onClick={e => { if (e.target === e.currentTarget) setFormData(null) }}
          >
            <LugarForm
              inicial={
                formData.id
                  ? formData
                  : (formData.pais_codigo || formData._keepPrecision)
                    ? {
                        pais_codigo:     formData.pais_codigo,
                        pais_nombre:     formData.pais_nombre,
                        _keepPrecision:  formData._keepPrecision,
                        _keepFechaInput: formData._keepFechaInput,
                        _keepAnioInput:  formData._keepAnioInput,
                        _keepEtiqueta:   formData._keepEtiqueta,
                      }
                    : null
              }
              onGuardar={handleGuardar}
              onGuardarYSiguiente={handleGuardarYSiguiente}
              onCancelar={() => setFormData(null)}
              cargando={formCargando}
              errorMsg={formError}
            />
          </div>
        )}
      </div>
    </AppLayout>
  )
}

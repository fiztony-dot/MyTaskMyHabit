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

// ── Formulario de búsqueda y lugar ──────────────────────────────────────────

function LugarForm({ inicial, onGuardar, onCancelar, cargando, errorMsg, onGuardarYSiguiente }) {
  const isEdicion = Boolean(inicial?.id)
  const hoy = HOY

  // Lugar seleccionado por el buscador
  const [lugarSeleccionado, setLugarSeleccionado] = useState(
    inicial?.pais_codigo
      ? {
          nombre:     inicial.nombre || '',
          pais_codigo: inicial.pais_codigo,
          pais_nombre: inicial.pais_nombre || '',
          lat:         inicial.lat ?? null,
          lng:         inicial.lng ?? null,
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

  // Campos del formulario
  const fechaDefecto = inicial?.fecha_visita || (inicial?.anio ? `${inicial.anio}-01-01` : hoy)
  const [fechaVisita, setFechaVisita] = useState(fechaDefecto)
  const [etiqueta,    setEtiqueta]    = useState(inicial?.etiqueta || '')
  const [notas,       setNotas]       = useState(inicial?.notas || '')

  // Manual override
  const [paisManual, setPaisManual] = useState(inicial?.pais_codigo || '')
  const [latManual,  setLatManual]  = useState(inicial?.lat?.toString() || '')
  const [lngManual,  setLngManual]  = useState(inicial?.lng?.toString() || '')

  // Refs
  const inputRef   = useRef(null)
  const listRef    = useRef(null)
  const debounceRef = useRef(null)
  const abortRef    = useRef(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  // Autocompletado con debounce 300ms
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
          setErrorBusq('La búsqueda no está disponible ahora. Puedes introducir los datos a mano.')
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
    // Rellena manual override con los valores del resultado
    setPaisManual(r.pais_codigo)
    setLatManual(r.lat?.toString() || '')
    setLngManual(r.lng?.toString() || '')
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
      ? lugarFinal.lng
      : (lngManual ? parseFloat(lngManual) : null)
    const anio = fechaVisita ? parseInt(fechaVisita.substring(0, 4), 10) : ANIO_MAX

    return { nombre, pais_codigo, pais_nombre, lat, lng, fecha_visita: fechaVisita, anio, etiqueta: etiqueta.trim() || null, notas: notas.trim() || null }
  }

  function validar() {
    const lugarFinal = lugarSeleccionado
    const pais = lugarFinal ? lugarFinal.pais_codigo : paisManual
    const nombre = lugarFinal ? lugarFinal.nombre : busqueda.trim()
    if (!nombre) return 'Selecciona o escribe un lugar'
    if (!pais) return 'Selecciona un país'
    if (!fechaVisita) return 'Indica la fecha de visita'
    if (fechaVisita > HOY) return 'La fecha de visita no puede ser futura'
    if (latManual && (parseFloat(latManual) < -90 || parseFloat(latManual) > 90))
      return 'La latitud debe estar entre -90 y 90'
    if (lngManual && (parseFloat(lngManual) < -180 || parseFloat(lngManual) > 180))
      return 'La longitud debe estar entre -180 y 180'
    return null
  }

  async function handleSubmit(e, siguienteTambien = false) {
    e.preventDefault()
    const err = validar()
    if (err) { return }
    if (siguienteTambien) {
      onGuardarYSiguiente(buildBody(), fechaVisita, etiqueta)
    } else {
      onGuardar(buildBody())
    }
  }

  const errorValidacion = validar()

  return (
    <form
      onSubmit={handleSubmit}
      className="lugar-modal"
      noValidate
      {...NO_FILL}
    >
      <h2 className="lugar-modal-titulo">
        {isEdicion ? 'Editar lugar' : 'Añadir lugar'}
      </h2>

      {errorMsg && <p className="lugar-modal-error">{errorMsg}</p>}

      {/* ── Búsqueda de lugar ── */}
      <div className="lugar-modal-campo">
        <label className="lugar-modal-label" htmlFor="lf-buscar">Buscar lugar *</label>

        {lugarSeleccionado ? (
          /* Resumen del lugar seleccionado */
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
          /* Campo de búsqueda con autocompletado */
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

            {errorBusq && (
              <p className="lf-buscar-error">{errorBusq}</p>
            )}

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

      {/* ── Fecha de visita ── */}
      <div className="lugar-modal-campo">
        <label className="lugar-modal-label" htmlFor="lf-fecha">Fecha de visita *</label>
        <input
          id="lf-fecha"
          type="date"
          className="lugar-modal-input"
          value={fechaVisita}
          onChange={e => setFechaVisita(e.target.value)}
          max={HOY}
          required
          {...NO_FILL}
        />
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
  const [etiquetasFiltro, setEtiquetasFiltro] = useState(new Set())
  const [guardadoAviso, setGuardadoAviso] = useState(false)

  const intervalRef = useRef(null)

  // document.title + app localStorage
  useEffect(() => {
    document.title = 'MyTravel'
    try { localStorage.setItem('mtmh_app', 'travel') } catch {}
  }, [])

  // ── Derivados de lugares ───────────────────────────────────────────────────
  const { anioMinDatos, anioMaxDatos, nPaises } = useMemo(() => {
    if (lugares.length === 0) return { anioMinDatos: ANIO_MIN, anioMaxDatos: ANIO_MAX, nPaises: 0 }
    const anios  = lugares.map(l => l.anio)
    const paises = new Set(lugares.filter(l => l.anio <= anioSel).map(l => l.pais_codigo))
    return { anioMinDatos: Math.min(...anios), anioMaxDatos: ANIO_MAX, nPaises: paises.size }
  }, [lugares, anioSel])

  // Etiquetas únicas con contadores
  const etiquetasList = useMemo(() => {
    const mapa = {}
    lugares.forEach(l => {
      if (l.etiqueta) mapa[l.etiqueta] = (mapa[l.etiqueta] || 0) + 1
    })
    return Object.entries(mapa).map(([etiqueta, count]) => ({ etiqueta, count })).sort((a, b) => b.count - a.count)
  }, [lugares])

  // Ajustar año inicial
  useEffect(() => {
    if (lugares.length > 0) {
      const min = Math.min(...lugares.map(l => l.anio))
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
    if (filtroPais) r = r.filter(l => l.pais_codigo === filtroPais)
    if (etiquetasFiltro.size > 0) r = r.filter(l => l.etiqueta && etiquetasFiltro.has(l.etiqueta))
    return r
  }, [lugares, busqueda, filtroPais, etiquetasFiltro])

  const paisesUnicos = useMemo(() =>
    [...new Set(lugares.map(l => l.pais_codigo))]
      .map(a2 => ({ alpha2: a2, nombre: PAISES_POR_A2[a2]?.nombre || a2 }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [lugares]
  )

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

  async function handleGuardarYSiguiente(body, fechaVisita, etiqueta) {
    setFormCargando(true); setFormError(null)
    try {
      await crear(body)
      setGuardadoAviso(true)
      setTimeout(() => setGuardadoAviso(false), 2500)
      // Abre nuevo formulario conservando fecha y etiqueta
      setFormData({ _keepFecha: fechaVisita, _keepEtiqueta: etiqueta })
    } catch (e) {
      setFormError(e.response?.data?.error || 'Error al guardar')
    } finally { setFormCargando(false) }
  }

  async function handleEliminar(id) {
    try { await eliminar(id) } catch {}
    setConfirmId(null)
  }

  function formatFecha(l) {
    if (l.fecha_visita) {
      return new Date(l.fecha_visita + 'T12:00:00').toLocaleDateString('es', { year: 'numeric', month: 'short', day: 'numeric' })
    }
    return l.anio?.toString() || ''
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
                <span className="lugares-header-pill">
                  {nPaises}<span className="lugares-header-pill-unit">&nbsp;{nPaises !== 1 ? 'países' : 'país'}</span>
                </span>
              )}
            </div>
            <button
              className="lugares-header-btn"
              onClick={() => setPlayando(p => !p)}
              aria-label={playando ? 'Pausar máquina del tiempo' : 'Reproducir máquina del tiempo'}
              title={playando ? 'Pausar' : 'Reproducir años'}
            >
              <span className="material-icons" aria-hidden="true">{playando ? 'pause' : 'play_arrow'}</span>
            </button>
            <button
              className="lugares-header-btn"
              onClick={() => { setFormData({}); setFormError(null) }}
              aria-label="Añadir lugar"
              title="Añadir lugar"
            >
              <span className="material-icons" aria-hidden="true">add_location_alt</span>
            </button>
          </header>

          {/* ── Tabs (mapa / lista) ── */}
          <nav className="lugares-tabs" aria-label="Vistas">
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
              <MapaMundi lugares={lugares} anioSeleccionado={anioSel} onPaisClick={handlePaisClick} />
              <div className="mapa-timeline">
                <button className="mapa-play-btn" onClick={() => setPlayando(p => !p)} aria-label={playando ? 'Pausar' : 'Reproducir'}>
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
                />
                <span className="mapa-timeline-anio" aria-live="polite">{anioSel}</span>
              </div>
              <div className="mapa-leyenda" aria-label="Leyenda del mapa">
                <div className="mapa-leyenda-item"><div className="mapa-leyenda-dot mapa-leyenda-dot--pendiente" aria-hidden="true" />Sin visitar</div>
                <div className="mapa-leyenda-item"><div className="mapa-leyenda-dot mapa-leyenda-dot--antes" aria-hidden="true" />Antes de {anioSel}</div>
                <div className="mapa-leyenda-item"><div className="mapa-leyenda-dot mapa-leyenda-dot--actual" aria-hidden="true" />En {anioSel}</div>
                <div className="mapa-leyenda-item"><div className="mapa-leyenda-dot mapa-leyenda-dot--ciudad" aria-hidden="true" />Coordenadas</div>
              </div>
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

              {paisesUnicos.length > 1 && (
                <div className="lugares-filtros" role="group" aria-label="Filtrar por país">
                  {paisesUnicos.map(p => (
                    <button
                      key={p.alpha2}
                      className={`lugares-filtro-btn${filtroPais === p.alpha2 ? ' lugares-filtro-btn--activo' : ''}`}
                      onClick={() => setFiltroPais(filtroPais === p.alpha2 ? null : p.alpha2)}
                      aria-pressed={filtroPais === p.alpha2}
                    >
                      {p.nombre}
                    </button>
                  ))}
                </div>
              )}

              {lugaresVisibles.length === 0 ? (
                <div className="lugares-lista-vacia">
                  {lugares.length === 0 ? 'Aún no has añadido ningún lugar. Pulsa + para empezar.' : 'No hay lugares que coincidan con los filtros.'}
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
                  : (formData.pais_codigo || formData._keepFecha)
                    ? { pais_codigo: formData.pais_codigo, pais_nombre: formData.pais_nombre, fecha_visita: formData._keepFecha, etiqueta: formData._keepEtiqueta }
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

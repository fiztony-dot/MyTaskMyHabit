import { useState, useEffect, useRef, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLugares } from '../hooks/useLugares'
import MapaMundi from '../components/mapa/MapaMundi'
import { PAISES, PAISES_POR_A2 } from '../data/paises'
import '../styles/lugares.css'

const ANIO_MIN = 1950
const ANIO_MAX = new Date().getFullYear()
const PAISES_ORDENADOS = [...PAISES].sort((a, b) => a[1].localeCompare(b[1], 'es'))

// ── Formulario de lugar ──────────────────────────────────────────────────────

function LugarForm({ inicial, onGuardar, onCancelar, cargando, errorMsg }) {
  const [nombre,     setNombre]     = useState(inicial?.nombre || '')
  const [paisAlpha2, setPaisAlpha2] = useState(inicial?.pais_codigo || '')
  const [anio,       setAnio]       = useState(inicial?.anio?.toString() || ANIO_MAX.toString())
  const [lat,        setLat]        = useState(inicial?.lat?.toString() || '')
  const [lng,        setLng]        = useState(inicial?.lng?.toString() || '')
  const [etiqueta,   setEtiqueta]   = useState(inicial?.etiqueta || '')
  const [notas,      setNotas]      = useState(inicial?.notas || '')

  const handleSubmit = (e) => {
    e.preventDefault()
    const info = PAISES_POR_A2[paisAlpha2]
    onGuardar({
      nombre:      nombre.trim(),
      pais_codigo: paisAlpha2,
      pais_nombre: info?.nombre || paisAlpha2,
      anio:        parseInt(anio, 10),
      lat:         lat  ? parseFloat(lat)  : null,
      lng:         lng  ? parseFloat(lng)  : null,
      etiqueta:    etiqueta.trim() || null,
      notas:       notas.trim()   || null,
    })
  }

  return (
    <form onSubmit={handleSubmit} className="lugar-modal" noValidate>
      <h2 className="lugar-modal-titulo">
        {inicial ? 'Editar lugar' : 'Añadir lugar'}
      </h2>

      {errorMsg && <p className="lugar-modal-error">{errorMsg}</p>}

      <div className="lugar-modal-campo">
        <label className="lugar-modal-label" htmlFor="lf-nombre">Nombre del lugar *</label>
        <input
          id="lf-nombre"
          className="lugar-modal-input"
          value={nombre}
          onChange={e => setNombre(e.target.value)}
          placeholder="Ej. Sagrada Família, Coliseo…"
          required
          maxLength={200}
        />
      </div>

      <div className="lugar-modal-campo">
        <label className="lugar-modal-label" htmlFor="lf-pais">País *</label>
        <select
          id="lf-pais"
          className="lugar-modal-select"
          value={paisAlpha2}
          onChange={e => setPaisAlpha2(e.target.value)}
          required
        >
          <option value="">— Elige un país —</option>
          {PAISES_ORDENADOS.map(([alpha2, nombre]) => (
            <option key={alpha2} value={alpha2}>{nombre}</option>
          ))}
        </select>
      </div>

      <div className="lugar-modal-fila">
        <div className="lugar-modal-campo">
          <label className="lugar-modal-label" htmlFor="lf-anio">Año de visita *</label>
          <input
            id="lf-anio"
            type="number"
            className="lugar-modal-input"
            value={anio}
            onChange={e => setAnio(e.target.value)}
            min={ANIO_MIN}
            max={ANIO_MAX}
            required
          />
        </div>
        <div className="lugar-modal-campo">
          <label className="lugar-modal-label" htmlFor="lf-etiqueta">Etiqueta</label>
          <input
            id="lf-etiqueta"
            className="lugar-modal-input"
            value={etiqueta}
            onChange={e => setEtiqueta(e.target.value)}
            placeholder="ciudad, parque…"
            maxLength={80}
          />
        </div>
      </div>

      <div className="lugar-modal-fila">
        <div className="lugar-modal-campo">
          <label className="lugar-modal-label" htmlFor="lf-lat">Latitud</label>
          <input
            id="lf-lat"
            type="number"
            step="any"
            className="lugar-modal-input"
            value={lat}
            onChange={e => setLat(e.target.value)}
            placeholder="41.3828"
            min={-90}
            max={90}
          />
        </div>
        <div className="lugar-modal-campo">
          <label className="lugar-modal-label" htmlFor="lf-lng">Longitud</label>
          <input
            id="lf-lng"
            type="number"
            step="any"
            className="lugar-modal-input"
            value={lng}
            onChange={e => setLng(e.target.value)}
            placeholder="2.1771"
            min={-180}
            max={180}
          />
        </div>
      </div>

      <div className="lugar-modal-campo">
        <label className="lugar-modal-label" htmlFor="lf-notas">Notas</label>
        <textarea
          id="lf-notas"
          className="lugar-modal-textarea"
          value={notas}
          onChange={e => setNotas(e.target.value)}
          placeholder="Recuerdos, detalles…"
          maxLength={1000}
        />
      </div>

      <div className="lugar-modal-acciones">
        <button
          type="button"
          className="lugar-modal-btn lugar-modal-btn--cancelar"
          onClick={onCancelar}
          disabled={cargando}
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="lugar-modal-btn lugar-modal-btn--guardar"
          disabled={cargando || !nombre.trim() || !paisAlpha2 || !anio}
        >
          {cargando ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  )
}

// ── Página principal ─────────────────────────────────────────────────────────

export default function Lugares() {
  const navigate = useNavigate()
  const { lugares, loading, error, recargar, crear, editar, eliminar } = useLugares()

  const [tab,          setTab]          = useState('mapa')   // 'mapa' | 'lista'
  const [anioSel,      setAnioSel]      = useState(ANIO_MAX)
  const [playando,     setPlayando]     = useState(false)
  const [formData,     setFormData]     = useState(null)      // null=cerrado, {}=nuevo, {id…}=editar
  const [formCargando, setFormCargando] = useState(false)
  const [formError,    setFormError]    = useState(null)
  const [confirmId,    setConfirmId]    = useState(null)
  const [busqueda,     setBusqueda]     = useState('')
  const [filtroPais,   setFiltroPais]   = useState(null)
  const [filtroAnio,   setFiltroAnio]   = useState(null)

  const intervalRef = useRef(null)

  // Años mínimo y máximo de los lugares guardados
  const { anioMinDatos, anioMaxDatos, nPaises } = useMemo(() => {
    if (lugares.length === 0) return { anioMinDatos: ANIO_MIN, anioMaxDatos: ANIO_MAX, nPaises: 0 }
    const anios  = lugares.map(l => l.anio)
    const paises = new Set(lugares.filter(l => l.anio <= anioSel).map(l => l.pais_codigo))
    return {
      anioMinDatos: Math.min(...anios),
      anioMaxDatos: ANIO_MAX,
      nPaises:      paises.size,
    }
  }, [lugares, anioSel])

  // Ajustar el año inicial al mínimo si hay datos
  useEffect(() => {
    if (lugares.length > 0) {
      const min = Math.min(...lugares.map(l => l.anio))
      setAnioSel(prev => Math.max(prev, min))
    }
  }, [lugares])

  // Play/pause automático
  useEffect(() => {
    if (!playando) {
      clearInterval(intervalRef.current)
      return
    }
    intervalRef.current = setInterval(() => {
      setAnioSel(prev => {
        if (prev >= anioMaxDatos) {
          setPlayando(false)
          return anioMaxDatos
        }
        return prev + 1
      })
    }, 700)
    return () => clearInterval(intervalRef.current)
  }, [playando, anioMaxDatos])

  const togglePlay = () => setPlayando(p => !p)

  // Abrir formulario de nuevo lugar pre-relleno con el país clickado en el mapa
  const handlePaisClick = (alpha2, nombre) => {
    setFormData({ pais_codigo: alpha2, pais_nombre: nombre, anio: anioSel })
    setFormError(null)
  }

  async function handleGuardar(body) {
    setFormCargando(true)
    setFormError(null)
    try {
      if (formData?.id) {
        await editar(formData.id, body)
      } else {
        await crear(body)
      }
      setFormData(null)
    } catch (e) {
      setFormError(e.response?.data?.error || 'Error al guardar')
    } finally {
      setFormCargando(false)
    }
  }

  async function handleEliminar(id) {
    try {
      await eliminar(id)
    } catch {
      // silencioso – el lugar permanece si falla
    }
    setConfirmId(null)
  }

  // ── Filtros de lista ─────────────────────────────────────────────────────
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
    if (filtroAnio) r = r.filter(l => l.anio === filtroAnio)
    return r
  }, [lugares, busqueda, filtroPais, filtroAnio])

  // Opciones únicas para filtros
  const paisesUnicos = useMemo(() =>
    [...new Set(lugares.map(l => l.pais_codigo))]
      .map(a2 => ({ alpha2: a2, nombre: PAISES_POR_A2[a2]?.nombre || a2 }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [lugares]
  )
  const aniosUnicos = useMemo(() =>
    [...new Set(lugares.map(l => l.anio))].sort((a, b) => b - a),
    [lugares]
  )

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="lugares-page">
      {/* ── Cabecera ── */}
      <div className="lugares-sticky">
        <header className="lugares-header">
          <button
            className="lugares-header-back"
            onClick={() => navigate('/tareas')}
            aria-label="Volver a Tareas"
          >
            <span className="material-icons" aria-hidden="true">arrow_back</span>
          </button>
          <div className="lugares-header-title-wrap">
            <span className="material-icons" style={{ color: 'var(--color-on-primary)', fontSize: 20, flexShrink: 0 }} aria-hidden="true">public</span>
            <h1 className="lugares-header-title">Mis lugares</h1>
            {nPaises > 0 && (
              <span className="lugares-header-pill">
                {nPaises}<span className="lugares-header-pill-unit">&nbsp;{nPaises !== 1 ? 'países' : 'país'}</span>
              </span>
            )}
          </div>
          <button
            className="lugares-header-btn"
            onClick={togglePlay}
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

        {/* ── Tabs ── */}
        <nav className="lugares-tabs" aria-label="Vistas">
          <button
            className={`lugares-tab-btn${tab === 'mapa' ? ' lugares-tab-btn--activo' : ''}`}
            onClick={() => setTab('mapa')}
            aria-current={tab === 'mapa' ? 'true' : undefined}
          >
            <span className="material-icons" aria-hidden="true">map</span>
            Mapa
          </button>
          <button
            className={`lugares-tab-btn${tab === 'lista' ? ' lugares-tab-btn--activo' : ''}`}
            onClick={() => setTab('lista')}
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
            <button
              onClick={recargar}
              style={{ padding: '0.375rem 0.875rem', background: 'var(--color-primary)', color: 'var(--color-on-primary)', border: 'none', borderRadius: 'var(--r-sm)', cursor: 'pointer', fontSize: '0.875rem' }}
            >
              Reintentar
            </button>
          </div>
        ) : tab === 'mapa' ? (
          /* ── Tab mapa ── */
          <div className="mapa-contenedor">
            <MapaMundi
              lugares={lugares}
              anioSeleccionado={anioSel}
              onPaisClick={handlePaisClick}
            />
            {/* Timeline */}
            <div className="mapa-timeline">
              <button
                className="mapa-play-btn"
                onClick={togglePlay}
                aria-label={playando ? 'Pausar' : 'Reproducir'}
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
              />
              <span className="mapa-timeline-anio" aria-live="polite">{anioSel}</span>
            </div>
            {/* Leyenda */}
            <div className="mapa-leyenda" aria-label="Leyenda del mapa">
              <div className="mapa-leyenda-item">
                <div className="mapa-leyenda-dot mapa-leyenda-dot--pendiente" aria-hidden="true" />
                Sin visitar
              </div>
              <div className="mapa-leyenda-item">
                <div className="mapa-leyenda-dot mapa-leyenda-dot--antes" aria-hidden="true" />
                Visitado antes de {anioSel}
              </div>
              <div className="mapa-leyenda-item">
                <div className="mapa-leyenda-dot mapa-leyenda-dot--actual" aria-hidden="true" />
                Visitado en {anioSel}
              </div>
              <div className="mapa-leyenda-item">
                <div className="mapa-leyenda-dot mapa-leyenda-dot--ciudad" aria-hidden="true" />
                Lugar con coords
              </div>
            </div>
          </div>
        ) : (
          /* ── Tab lista ── */
          <div className="lugares-lista-contenedor">
            {/* Búsqueda */}
            <div className="lugares-busqueda">
              <span className="material-icons" aria-hidden="true">search</span>
              <input
                type="search"
                className="lugares-busqueda-input"
                placeholder="Buscar lugares…"
                value={busqueda}
                onChange={e => setBusqueda(e.target.value)}
                aria-label="Buscar lugares"
              />
              {busqueda && (
                <button
                  onClick={() => setBusqueda('')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', display: 'flex' }}
                  aria-label="Limpiar búsqueda"
                >
                  <span className="material-icons" style={{ fontSize: 18 }} aria-hidden="true">close</span>
                </button>
              )}
            </div>

            {/* Filtros */}
            {(paisesUnicos.length > 1 || aniosUnicos.length > 1) && (
              <div className="lugares-filtros" role="group" aria-label="Filtros">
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
                {aniosUnicos.map(a => (
                  <button
                    key={a}
                    className={`lugares-filtro-btn${filtroAnio === a ? ' lugares-filtro-btn--activo' : ''}`}
                    onClick={() => setFiltroAnio(filtroAnio === a ? null : a)}
                    aria-pressed={filtroAnio === a}
                  >
                    {a}
                  </button>
                ))}
              </div>
            )}

            {/* Lista */}
            {lugaresVisibles.length === 0 ? (
              <div className="lugares-lista-vacia">
                {lugares.length === 0
                  ? 'Aún no has añadido ningún lugar. Pulsa + para empezar.'
                  : 'No hay lugares que coincidan con los filtros.'
                }
              </div>
            ) : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }} aria-label="Lista de lugares">
                {lugaresVisibles.map(l => (
                  <li key={l.id}>
                    {confirmId === l.id ? (
                      <div className="lugar-card" style={{ background: 'var(--color-danger-tint)' }}>
                        <div className="lugar-card-info">
                          <p className="lugar-card-nombre" style={{ color: 'var(--color-danger)' }}>
                            ¿Eliminar «{l.nombre}»?
                          </p>
                          <p style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', margin: '0.125rem 0 0' }}>
                            Esta acción no se puede deshacer.
                          </p>
                        </div>
                        <div className="lugar-card-acciones">
                          <button
                            className="lugar-card-btn"
                            onClick={() => setConfirmId(null)}
                            aria-label="Cancelar eliminación"
                          >
                            <span className="material-icons" aria-hidden="true">close</span>
                          </button>
                          <button
                            className="lugar-card-btn lugar-card-btn--danger"
                            onClick={() => handleEliminar(l.id)}
                            aria-label="Confirmar eliminación"
                          >
                            <span className="material-icons" aria-hidden="true">delete</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="lugar-card">
                        <div className="lugar-card-icono" aria-hidden="true">
                          <span className="material-icons">
                            {l.lat != null && l.lng != null ? 'location_on' : 'public'}
                          </span>
                        </div>
                        <div className="lugar-card-info">
                          <p className="lugar-card-nombre">{l.nombre}</p>
                          <div className="lugar-card-meta">
                            <span>{l.pais_nombre}</span>
                            <span className="lugar-card-pill">{l.anio}</span>
                            {l.etiqueta && (
                              <span className="lugar-card-pill" style={{ background: 'var(--color-surface-2)', color: 'var(--color-text-muted)' }}>
                                {l.etiqueta}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="lugar-card-acciones">
                          <button
                            className="lugar-card-btn"
                            onClick={() => { setFormData(l); setFormError(null) }}
                            aria-label={`Editar ${l.nombre}`}
                          >
                            <span className="material-icons" aria-hidden="true">edit</span>
                          </button>
                          <button
                            className="lugar-card-btn lugar-card-btn--danger"
                            onClick={() => setConfirmId(l.id)}
                            aria-label={`Eliminar ${l.nombre}`}
                          >
                            <span className="material-icons" aria-hidden="true">delete_outline</span>
                          </button>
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
            inicial={formData.id ? formData : (formData.pais_codigo ? formData : null)}
            onGuardar={handleGuardar}
            onCancelar={() => setFormData(null)}
            cargando={formCargando}
            errorMsg={formError}
          />
        </div>
      )}
    </div>
  )
}

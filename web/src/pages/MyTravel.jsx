import { useEffect, useRef, useState, useId, useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import Rail from '../components/layout/Rail'
import SidebarMyTravel from '../components/layout/SidebarMyTravel'
import MapaMundi from '../components/mapa/MapaMundi'
import { useLugares } from '../hooks/useLugares'
import { useAuth } from '../hooks/useAuth'
import { buscarLugar, traducirError } from '../api/lugares'
import { PAISES, PAISES_POR_A2, PAISES_POR_CONT, CONTINENTES, TOTAL_PAISES } from '../data/paises'
import { getCentroPais } from '../lib/geoCentroid'
import * as FlagIcons from 'country-flag-icons/react/3x2'
import '../styles/lugares.css'
import '../styles/travel.css'

// ── Helpers ───────────────────────────────────────────────────────────────────

const normalizar = s => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

function coordsValidas(lat, lng) {
  if (lat == null || lng == null) return false
  const la = +lat, lo = +lng
  return isFinite(la) && isFinite(lo) && la >= -90 && la <= 90 && lo >= -180 && lo <= 180
}

function formatFecha(l) {
  if (l.fecha_visita) {
    return new Date(l.fecha_visita + 'T12:00:00').toLocaleDateString('es-ES', {
      day: 'numeric', month: 'long', year: 'numeric',
    })
  }
  if (l.anio) return String(l.anio)
  return 'Sin fecha'
}

function tituloVisita(l) {
  if (l.fecha_visita) return `Visitada el ${formatFecha(l)}`
  return l.anio ? `Visitada en ${l.anio}` : 'Sin fecha'
}

function buildFechaParams(precision, dia, mes, anio) {
  if (precision === 'dia' && dia) return { fecha_visita: dia, anio: parseInt(dia) }
  if (precision === 'mes' && mes) {
    const [y, m] = mes.split('-')
    return { fecha_visita: `${y}-${m}-01`, anio: parseInt(y) }
  }
  if (precision === 'anio' && anio) {
    return { anio: parseInt(anio), fecha_visita: null }
  }
  return { fecha_visita: null, anio: null }
}

// ── Bandera: redonda con SVG de country-flag-icons (fallback: círculo con código) ──

function Bandera({ alpha2, size = 24 }) {
  const code = (alpha2 || '??').toUpperCase()
  const FlagComp = FlagIcons[code]
  if (FlagComp) {
    return (
      <span
        className="travel-pais-bandera travel-pais-bandera--flag"
        style={{ width: size, height: size }}
        aria-hidden="true"
        title={code}
      >
        <FlagComp width={Math.round(size * 1.5)} height={size} aria-hidden="true" />
      </span>
    )
  }
  return (
    <span
      className="travel-pais-bandera"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.35) }}
      aria-hidden="true"
      title={code}
    >
      {code}
    </span>
  )
}

// ── Fila de estadísticas ─────────────────────────────────────────────────────

function StatsRow({ nPaisesVisitados, nPaisesSinAnio, nCiudades, porcentajeMundo, nNuevosAnio, anioSel }) {
  const pct = Math.min(100, porcentajeMundo)
  const barWidth = Math.max(pct > 0 ? 4 : 0, (pct / 100) * 100)
  return (
    <div className="travel-stats-row">
      <div className="travel-stat-card">
        <span className="travel-stat-value">{nPaisesVisitados}</span>
        <span className="travel-stat-label">
          países{nPaisesSinAnio > 0
            ? <sup
                tabIndex={0}
                title={`Incluye ${nPaisesSinAnio} países sin año`}
                aria-label={`incluye ${nPaisesSinAnio} países sin año`}
                style={{ cursor: 'help' }}>*</sup>
            : null}
        </span>
      </div>
      <div className="travel-stat-card">
        <span className="travel-stat-value">{nCiudades}</span>
        <span className="travel-stat-label">ciudades</span>
      </div>
      <div
        className="travel-stat-card travel-stat-card--mundo"
        title="Calculado sobre 197 países: 195 reconocidos habitualmente, más Taiwán y el Sáhara Occidental"
      >
        <span className="travel-stat-value">{pct.toFixed(1).replace('.', ',')}%</span>
        <span className="travel-stat-label">mundo</span>
        <div className="travel-stat-bar-track">
          <div className="travel-stat-bar-fill" style={{ width: `${barWidth}%` }} />
        </div>
      </div>
      <div className="travel-stat-card">
        <span className="travel-stat-value travel-stat-value--accent">
          {nNuevosAnio > 0 ? `+${nNuevosAnio}` : '—'}
        </span>
        <span className="travel-stat-label">en {anioSel}</span>
      </div>
    </div>
  )
}

// ── Pills de continente ───────────────────────────────────────────────────────

function ContinentePills({ continenteSel, setContinenteSel, visitadosPorCont }) {
  const pills = [
    { key: null, label: 'Todos' },
    ...Object.entries(CONTINENTES).map(([k, label]) => ({ key: k, label })),
  ]

  return (
    <div
      className="travel-cont-pills"
      role="group"
      aria-label="Continente"
    >
      {pills.map(({ key, label }) => {
        const count = key ? (visitadosPorCont[key] || 0) : null
        const isActive = continenteSel === key
        const resaltada = isActive
        const atenuada = continenteSel !== null && !isActive
        return (
          <button
            key={key ?? 'todos'}
            className={`travel-cont-pill${resaltada ? ' travel-cont-pill--activo' : ''}${atenuada ? ' travel-cont-pill--atenuada' : ''}`}
            onClick={() => setContinenteSel(isActive ? null : key)}
            aria-pressed={isActive}
            aria-label={count != null ? `${label} (${count} países visitados)` : label}
          >
            <span className="travel-cont-pill-label" data-label={label}>{label}</span>
            {count != null && <span className="travel-cont-pill-count">{count}</span>}
          </button>
        )
      })}
    </div>
  )
}

// ── Selector de precisión de fecha ───────────────────────────────────────────

function FechaSelector({ precision, setPrecision, dia, setDia, mes, setMes, anio, setAnio }) {
  const opciones = [
    { k: 'sin_fecha', label: 'No lo recuerdo' },
    { k: 'anio', label: 'Año' },
    { k: 'mes', label: 'Mes y año' },
    { k: 'dia', label: 'Fecha exacta' },
  ]
  return (
    <div className="lugar-modal-campo">
      <label className="lugar-modal-label">Primera visita</label>
      <p className="lf-fecha-hint">Si has estado varias veces, pon la primera.</p>
      <div className="lf-precision-tabs">
        {opciones.map(o => (
          <button
            key={o.k}
            type="button"
            className={`lf-precision-tab${precision === o.k ? ' activo' : ''}`}
            onClick={() => setPrecision(o.k)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {precision === 'dia' && (
        <input type="date" className="lugar-modal-input" value={dia}
          onChange={e => setDia(e.target.value)} autoComplete="off" />
      )}
      {precision === 'mes' && (
        <input type="month" className="lugar-modal-input" value={mes}
          onChange={e => setMes(e.target.value)} autoComplete="off" />
      )}
      {precision === 'anio' && (
        <input type="number" className="lugar-modal-input" value={anio}
          onChange={e => setAnio(e.target.value)}
          min="1900" max={new Date().getFullYear()} placeholder="Ej. 2019"
          autoComplete="off" />
      )}
    </div>
  )
}

// ── Formulario de ciudad ──────────────────────────────────────────────────────

function LugarCiudadForm({ form, onClose, onGuardar, lugares }) {
  const editando = form.modo === 'editar'
  const modoCorregir = !!(editando && form.modoCorregir)
  const lug = form.lugar || {}

  const queryInicial = form.queryInicial || (modoCorregir ? lug.nombre : '')
  const [query, setQuery] = useState(modoCorregir ? (queryInicial || '') : (editando ? '' : (form.queryInicial || '')))
  const [resultados, setResultados] = useState([])
  const [cargandoGeo, setCargandoGeo] = useState(false)
  const [errorGeo, setErrorGeo] = useState('')
  const [lugarSel, setLugarSel] = useState(
    modoCorregir
      ? null
      : editando
        ? { nombre: lug.nombre, pais_codigo: lug.pais_codigo, pais_nombre: lug.pais_nombre,
            lat: lug.lat, lon: lug.lng, display: `${lug.nombre}, ${lug.pais_nombre}` }
        : null
  )
  const [precision, setPrecision] = useState(() => {
    if (lug.fecha_visita) return 'dia'
    if (lug.anio) return 'anio'
    return 'sin_fecha'
  })
  const [dia, setDia] = useState(lug.fecha_visita || '')
  const [mes, setMes] = useState(lug.fecha_visita ? lug.fecha_visita.substring(0, 7) : '')
  const [anio, setAnio] = useState(lug.anio ? String(lug.anio) : '')
  const [etiqueta, setEtiqueta] = useState(lug.etiqueta || '')
  const [notas, setNotas] = useState(lug.notas || '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [sinUbicacionWarn, setSinUbicacionWarn] = useState(false)
  const [duplicadoInfo, setDuplicadoInfo] = useState(null)

  const debounceRef = useRef(null)
  const inputRef = useRef(null)
  useEffect(() => { if (!editando && inputRef.current) inputRef.current.focus() }, [editando])
  useEffect(() => {
    const q = form.queryInicial?.trim()
    if (!editando && q?.length >= 2) handleQuery(form.queryInicial)
    if (modoCorregir && queryInicial?.trim().length >= 2) handleQuery(queryInicial)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const checkDuplicado = useCallback((sel) => {
    if (!sel) { setDuplicadoInfo(null); return }
    if (editando) { setDuplicadoInfo(null); return }
    const nomNorm = normalizar(sel.nombre)
    const dup = lugares.find(l =>
      (l.tipo ?? 'ciudad') === 'ciudad' &&
      l.pais_codigo === sel.pais_codigo &&
      normalizar(l.nombre) === nomNorm
    )
    setDuplicadoInfo(dup ? { mensaje: `Ya tienes "${dup.nombre}" en tu lista`, id: dup.id } : null)
  }, [lugares, editando])

  const handleQuery = (val) => {
    setQuery(val)
    setResultados([])
    setErrorGeo('')
    clearTimeout(debounceRef.current)
    if (val.trim().length < 2) return
    debounceRef.current = setTimeout(async () => {
      setCargandoGeo(true)
      try {
        const res = await buscarLugar(val)
        setResultados(res || [])
        if (!res?.length) setErrorGeo('Sin resultados. Prueba otro nombre.')
      } catch { setErrorGeo('Error buscando. Inténtalo de nuevo.') }
      finally { setCargandoGeo(false) }
    }, 380)
  }

  const seleccionar = (r) => {
    setLugarSel(r)
    setResultados([])
    setQuery('')
    checkDuplicado(r)
  }

  const handleGuardar = async (cerrar) => {
    if (!lugarSel) {
      if (modoCorregir) {
        if (!sinUbicacionWarn) { setSinUbicacionWarn(true); return }
        // Segunda vez: guardar con los datos originales pero sin coords nuevas
      } else {
        setError('Busca y selecciona una ciudad'); return
      }
    }
    if (duplicadoInfo) return
    setGuardando(true); setError(''); setSinUbicacionWarn(false)
    try {
      const sel = lugarSel || { nombre: lug.nombre, pais_codigo: lug.pais_codigo, pais_nombre: lug.pais_nombre, lat: null, lon: null }
      const { fecha_visita, anio: anioVal } = buildFechaParams(precision, dia, mes, anio)
      const datos = {
        tipo: 'ciudad',
        nombre: sel.nombre,
        pais_codigo: sel.pais_codigo,
        pais_nombre: sel.pais_nombre,
        lat: sel.lat ?? null,
        lng: sel.lon ?? sel.lng ?? null,
        fecha_visita, anio: anioVal,
        etiqueta: etiqueta.trim() || null,
        notas: notas.trim() || null,
      }
      if (editando) datos.id = lug.id
      const res = await onGuardar(datos, cerrar)
      if (res?.error) { setError(res.error); return }
      if (!cerrar) {
        setLugarSel(null); setQuery(''); setResultados([])
        setDia(''); setMes(''); setAnio(''); setEtiqueta(''); setNotas('')
        setPrecision('sin_fecha'); setDuplicadoInfo(null)
        if (inputRef.current) inputRef.current.focus()
      }
    } catch (e) { setError(traducirError(e))
    } finally { setGuardando(false) }
  }

  const etiquetasExistentes = [...new Set(
    lugares.filter(l => l.etiqueta).map(l => l.etiqueta)
  )].slice(0, 8)

  return (
    <div className="lugar-modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="lugar-modal" role="dialog" aria-modal="true">
        <h2 className="lugar-modal-titulo">
          {editando ? 'Editar ciudad' : 'Añadir ciudad'}
        </h2>

        {modoCorregir && (
          <div className="lf-corregir-aviso">
            <span className="material-icons" aria-hidden="true">my_location</span>
            <span>Elige el lugar para recalcular su ubicación en el mapa.
              {sinUbicacionWarn && <strong> El lugar seguirá sin punto en el mapa si no seleccionas uno. Pulsa "Guardar" de nuevo para continuar.</strong>}
            </span>
          </div>
        )}

        {!lugarSel ? (
          <div className="lugar-modal-campo">
            <label className="lugar-modal-label">Ciudad</label>
            <div className="lf-buscar-wrap">
              <div className="lf-buscar-input-row">
                <span className="material-icons lf-buscar-icono" aria-hidden="true">search</span>
                <input
                  ref={inputRef}
                  className="lugar-modal-input lf-buscar-input"
                  type="text"
                  placeholder="Nombre de la ciudad…"
                  value={query}
                  onChange={e => handleQuery(e.target.value)}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck="false"
                />
                {cargandoGeo && <span className="lf-buscar-spinner" aria-label="Buscando…" />}
              </div>
              {resultados.length > 0 && (
                <ul className="lf-resultados" role="listbox">
                  {resultados.map((r, i) => (
                    <li key={i} className="lf-resultado"
                      role="option" onClick={() => seleccionar(r)}>
                      <span className="material-icons lf-resultado-icono" aria-hidden="true">location_city</span>
                      <span className="lf-resultado-texto">{r.display}</span>
                    </li>
                  ))}
                </ul>
              )}
              {!cargandoGeo && errorGeo && <p className="lf-buscar-error">{errorGeo}</p>}
            </div>
          </div>
        ) : (
          <div className="lugar-modal-campo">
            <label className="lugar-modal-label">Ciudad</label>
            {duplicadoInfo && (
              <div className="lf-duplicado-aviso">
                <span className="material-icons" aria-hidden="true">warning</span>
                <span>{duplicadoInfo.mensaje}</span>
              </div>
            )}
            <div className={`lf-seleccionado${duplicadoInfo ? ' lf-seleccionado--dup' : ''}`}>
              <span className="material-icons" aria-hidden="true">
                {duplicadoInfo ? 'warning' : 'check_circle'}
              </span>
              <div className="lf-seleccionado-info">
                <p className="lf-seleccionado-nombre">{lugarSel.nombre}</p>
                <p className="lf-seleccionado-pais">{lugarSel.display || lugarSel.pais_nombre}</p>
                {!coordsValidas(lugarSel.lat, lugarSel.lon ?? lugarSel.lng) && (
                  <p className="lf-no-coords">Sin coordenadas: no aparecerá punto en el mapa</p>
                )}
              </div>
              <button type="button" className="lf-seleccionado-cambiar"
                onClick={() => { setLugarSel(null); setDuplicadoInfo(null); setQuery('') }}>
                Cambiar
              </button>
            </div>
          </div>
        )}

        <FechaSelector
          precision={precision} setPrecision={setPrecision}
          dia={dia} setDia={setDia}
          mes={mes} setMes={setMes}
          anio={anio} setAnio={setAnio}
        />

        <div className="lugar-modal-campo">
          <label className="lugar-modal-label">Etiqueta</label>
          <input className="lugar-modal-input" type="text" value={etiqueta}
            onChange={e => setEtiqueta(e.target.value)}
            placeholder="Ej. mochilero, trabajo, familia…"
            autoComplete="off" maxLength={50} />
          {etiquetasExistentes.length > 0 && (
            <div className="lf-etiquetas-sugeridas">
              {etiquetasExistentes.map(et => (
                <button key={et} type="button"
                  className={`lf-etiqueta-chip${etiqueta === et ? ' activo' : ''}`}
                  onClick={() => setEtiqueta(etiqueta === et ? '' : et)}>
                  {et}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lugar-modal-campo">
          <label className="lugar-modal-label">Notas</label>
          <textarea className="lugar-modal-textarea" value={notas}
            onChange={e => setNotas(e.target.value)}
            placeholder="Recuerdos, alojamiento, consejos…"
            rows={2} maxLength={500} />
        </div>

        {error && <p className="lugar-modal-error">{error}</p>}

        <div className="lugar-modal-acciones">
          <button type="button" className="lugar-modal-btn lugar-modal-btn--cancelar"
            onClick={onClose} disabled={guardando}>Cancelar</button>
          {!editando && (
            <button type="button" className="lugar-modal-btn lugar-modal-btn--secundario"
              onClick={() => handleGuardar(false)}
              disabled={guardando || !lugarSel || !!duplicadoInfo}>
              Guardar y añadir otro
            </button>
          )}
          <button type="button" className="lugar-modal-btn lugar-modal-btn--guardar"
            onClick={() => handleGuardar(true)}
            disabled={guardando || !lugarSel || !!duplicadoInfo}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Formulario de país ────────────────────────────────────────────────────────

function LugarPaisForm({ form, onClose, onGuardar, lugares }) {
  const editando = form.modo === 'editar'
  const lug = form.lugar || {}

  const [busquedaPais, setBusquedaPais] = useState(
    editando ? lug.pais_nombre : (form.paisInicial?.nombre || '')
  )
  const [paisSel, setPaisSel] = useState(
    editando ? { alpha2: lug.pais_codigo, nombre: lug.pais_nombre } :
    form.paisInicial ? form.paisInicial : null
  )
  const [listaVisible, setListaVisible] = useState(false)
  const [precision, setPrecision] = useState(() => {
    if (lug.fecha_visita) return 'dia'
    if (lug.anio) return 'anio'
    return 'sin_fecha'
  })
  const [dia, setDia] = useState(lug.fecha_visita || '')
  const [mes, setMes] = useState(lug.fecha_visita ? lug.fecha_visita.substring(0, 7) : '')
  const [anio, setAnio] = useState(lug.anio ? String(lug.anio) : '')
  const [etiqueta, setEtiqueta] = useState(lug.etiqueta || '')
  const [notas, setNotas] = useState(lug.notas || '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const inputRef = useRef(null)
  useEffect(() => { if (!editando && inputRef.current) inputRef.current.focus() }, [editando])

  const paisesFiltrados = busquedaPais.trim().length > 0
    ? PAISES.filter(([, nombre]) => normalizar(nombre).includes(normalizar(busquedaPais))).slice(0, 20)
    : PAISES.slice(0, 20)

  const yaEsPais = paisSel && lugares.some(l =>
    l.tipo === 'pais' && l.pais_codigo === paisSel.alpha2 &&
    (!editando || l.id !== lug.id)
  )
  const nCiudadesDelPais = paisSel
    ? lugares.filter(l => (l.tipo ?? 'ciudad') === 'ciudad' && l.pais_codigo === paisSel.alpha2).length
    : 0

  const selPais = (alpha2, nombre) => {
    setPaisSel({ alpha2, nombre })
    setBusquedaPais(nombre)
    setListaVisible(false)
  }

  const handleGuardar = async () => {
    if (!paisSel) { setError('Selecciona un país'); return }
    if (yaEsPais) return
    setGuardando(true); setError('')
    try {
      const { fecha_visita, anio: anioVal } = buildFechaParams(precision, dia, mes, anio)
      let lat = lug.lat ?? null, lng = lug.lng ?? null
      if (!editando || lat == null) {
        const centro = await getCentroPais(paisSel.alpha2)
        if (centro) { lat = centro.lat; lng = centro.lng }
      }
      const datos = {
        tipo: 'pais',
        nombre: paisSel.nombre,
        pais_codigo: paisSel.alpha2,
        pais_nombre: paisSel.nombre,
        lat, lng,
        fecha_visita, anio: anioVal,
        etiqueta: etiqueta.trim() || null,
        notas: notas.trim() || null,
      }
      if (editando) datos.id = lug.id
      const res = await onGuardar(datos, true)
      if (res?.error) setError(res.error)
    } catch (e) { setError(traducirError(e))
    } finally { setGuardando(false) }
  }

  return (
    <div className="lugar-modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="lugar-modal" role="dialog" aria-modal="true">
        <h2 className="lugar-modal-titulo">
          {editando ? 'Editar país' : 'Añadir país'}
        </h2>

        <div className="lugar-modal-campo">
          <label className="lugar-modal-label">País</label>
          <div className="lf-buscar-wrap">
            <div className="lf-buscar-input-row">
              <span className="material-icons lf-buscar-icono" aria-hidden="true">flag</span>
              <input
                ref={inputRef}
                className="lugar-modal-input lf-buscar-input"
                type="text"
                placeholder="Busca un país…"
                value={busquedaPais}
                onChange={e => { setBusquedaPais(e.target.value); setPaisSel(null); setListaVisible(true) }}
                onFocus={() => setListaVisible(true)}
                autoComplete="off"
                autoCorrect="off"
              />
            </div>
            {listaVisible && paisesFiltrados.length > 0 && (
              <ul className="lf-resultados" role="listbox">
                {paisesFiltrados.map(([alpha2, nombre]) => (
                  <li key={alpha2} className="lf-resultado"
                    role="option" onClick={() => selPais(alpha2, nombre)}>
                    <span className="material-icons lf-resultado-icono" aria-hidden="true">flag</span>
                    <span className="lf-resultado-texto">{nombre}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {paisSel && yaEsPais && (
          <p className="lugar-modal-error">
            Ya tienes {paisSel.nombre} como país visitado. Puedes editarlo desde la lista.
          </p>
        )}
        {paisSel && !yaEsPais && nCiudadesDelPais > 0 && (
          <p className="lf-pais-aviso">
            Ya tienes {nCiudadesDelPais} ciudad{nCiudadesDelPais !== 1 ? 'es' : ''} en {paisSel.nombre}.
            Se añadirá el registro de país.
          </p>
        )}

        <FechaSelector
          precision={precision} setPrecision={setPrecision}
          dia={dia} setDia={setDia}
          mes={mes} setMes={setMes}
          anio={anio} setAnio={setAnio}
        />

        <div className="lugar-modal-campo">
          <label className="lugar-modal-label">Etiqueta</label>
          <input className="lugar-modal-input" type="text" value={etiqueta}
            onChange={e => setEtiqueta(e.target.value)}
            placeholder="Ej. mochilero, trabajo…" autoComplete="off" maxLength={50} />
        </div>

        <div className="lugar-modal-campo">
          <label className="lugar-modal-label">Notas</label>
          <textarea className="lugar-modal-textarea" value={notas}
            onChange={e => setNotas(e.target.value)}
            placeholder="Recuerdos, contexto…" rows={2} maxLength={500} />
        </div>

        {error && <p className="lugar-modal-error">{error}</p>}

        <div className="lugar-modal-acciones">
          <button type="button" className="lugar-modal-btn lugar-modal-btn--cancelar"
            onClick={onClose} disabled={guardando}>Cancelar</button>
          <button type="button" className="lugar-modal-btn lugar-modal-btn--guardar"
            onClick={handleGuardar}
            disabled={guardando || !paisSel || yaEsPais}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Lista de países ───────────────────────────────────────────────────────────

function ListaPaises({ lugares, busqueda, onEditar, onEliminar, onSelectPais, paisFocused, continenteSel, onAnadirPais, onAnadirCiudad }) {
  const paisesMapa = {}
  for (const l of lugares) {
    const a2 = l.pais_codigo
    if (!paisesMapa[a2]) {
      paisesMapa[a2] = { alpha2: a2, nombre: l.pais_nombre, ciudades: 0, anios: [], tienePaisRecord: false, lugPais: null }
    }
    if ((l.tipo ?? 'ciudad') === 'ciudad') paisesMapa[a2].ciudades++
    if (l.tipo === 'pais') { paisesMapa[a2].tienePaisRecord = true; paisesMapa[a2].lugPais = l }
    if (l.anio) paisesMapa[a2].anios.push(l.anio)
  }

  let listaPaises = Object.values(paisesMapa)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))

  if (continenteSel) {
    const contSet = PAISES_POR_CONT[continenteSel] || new Set()
    listaPaises = listaPaises.filter(p => contSet.has(p.alpha2))
  }

  const filtrados = busqueda.trim()
    ? listaPaises.filter(p => normalizar(p.nombre).includes(normalizar(busqueda)))
    : listaPaises

  if (filtrados.length === 0) {
    if (continenteSel && listaPaises.length === 0) {
      return (
        <div className="lugares-lista-vacia">
          <span>Aún no has visitado ningún país de {CONTINENTES[continenteSel]}.</span>
        </div>
      )
    }
    const texBusq = busqueda.trim()
    if (texBusq) {
      const coincidencia = PAISES.find(([, nombre]) => normalizar(nombre).includes(normalizar(texBusq)))
      const yaGuardado = coincidencia && lugares.some(l => l.pais_codigo === coincidencia[0])
      return (
        <div className="lugares-lista-vacia">
          <span>Sin resultados para «{texBusq}»</span>
          {!yaGuardado && coincidencia && onAnadirPais && (
            <button className="lugares-lista-vacia-btn"
              onClick={() => onAnadirPais(coincidencia[0], coincidencia[1])}>
              Marcar «{coincidencia[1]}» como visitado
            </button>
          )}
          {!yaGuardado && !coincidencia && onAnadirCiudad && (
            <button className="lugares-lista-vacia-btn"
              onClick={() => onAnadirCiudad(texBusq)}>
              Añadir ciudad «{texBusq}»
            </button>
          )}
        </div>
      )
    }
    return <div className="lugares-lista-vacia"><span>Aún no has añadido lugares</span></div>
  }

  return (
    <div className="travel-lista-paises">
      {filtrados.map(p => {
        const minAnio = p.anios.length > 0 ? Math.min(...p.anios) : null
        const isFocused = p.alpha2 === paisFocused
        return (
          <div
            key={p.alpha2}
            className={`travel-pais-item${isFocused ? ' travel-pais-item--focused' : ''}`}
            onClick={() => onSelectPais && onSelectPais(isFocused ? null : p.alpha2)}
            role="button"
            tabIndex={0}
            onKeyDown={e => e.key === 'Enter' && onSelectPais && onSelectPais(isFocused ? null : p.alpha2)}
            aria-pressed={isFocused}
          >
            <Bandera alpha2={p.alpha2} size={24} />
            <div className="travel-pais-info">
              <span className="travel-pais-nombre">{p.nombre}</span>
              <span className="travel-pais-meta">
                {p.ciudades > 0 ? `${p.ciudades} ciudad${p.ciudades !== 1 ? 'es' : ''}` : 'Solo país'}
                {minAnio ? ` · desde ${minAnio}` : ' · sin año'}
              </span>
            </div>
            {p.lugPais && (
              <div className="travel-pais-acciones" onClick={e => e.stopPropagation()}>
                <button className="lugar-card-btn" title="Editar"
                  onClick={() => onEditar(p.lugPais)}>
                  <span className="material-icons" aria-hidden="true">edit</span>
                </button>
                <button className="lugar-card-btn lugar-card-btn--danger" title="Eliminar"
                  onClick={() => onEliminar(p.lugPais)}>
                  <span className="material-icons" aria-hidden="true">delete_outline</span>
                </button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

const CLAVE_COLAPSADOS = 'mtmh_travel_paises_colapsados'

function leerColapsados() {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE_COLAPSADOS))
    return Array.isArray(v) ? v : []
  } catch { return [] }
}

// ── Lista de ciudades ─────────────────────────────────────────────────────────

function ListaCiudades({ lugares, anioSel, busqueda, onEditar, onEliminar, onCorregir, continenteSel, onAnadirCiudad }) {
  const idBase = useId()
  const [colapsados, setColapsados] = useState(leerColapsados)
  // Plegados hechos durante una búsqueda: solo valen para ese texto y no se guardan
  const [plegadosBusqueda, setPlegadosBusqueda] = useState({ texto: '', codigos: [] })
  const ciudades = lugares.filter(l => (l.tipo ?? 'ciudad') === 'ciudad')
  const ciudadesAno = anioSel != null
    ? ciudades.filter(l => l.anio == null || l.anio <= anioSel)
    : ciudades

  let filtradas = busqueda.trim()
    ? ciudadesAno.filter(l =>
        normalizar(l.nombre).includes(normalizar(busqueda)) ||
        normalizar(l.pais_nombre).includes(normalizar(busqueda))
      )
    : ciudadesAno

  if (continenteSel) {
    const contSet = PAISES_POR_CONT[continenteSel] || new Set()
    filtradas = filtradas.filter(l => contSet.has(l.pais_codigo))
  }

  const grupos = {}
  for (const c of filtradas) {
    if (!grupos[c.pais_codigo]) grupos[c.pais_codigo] = { nombre: c.pais_nombre, alpha2: c.pais_codigo, ciudades: [] }
    grupos[c.pais_codigo].ciudades.push(c)
  }
  const gruposOrdenados = Object.values(grupos)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))

  if (filtradas.length === 0) {
    if (continenteSel) {
      const contSet = PAISES_POR_CONT[continenteSel] || new Set()
      const hayEnCont = ciudadesAno.some(l => contSet.has(l.pais_codigo))
      if (!hayEnCont) {
        return (
          <div className="lugares-lista-vacia">
            <span>Aún no has visitado ningún país de {CONTINENTES[continenteSel]}.</span>
          </div>
        )
      }
    }
    const texBusq = busqueda.trim()
    if (texBusq) {
      const yaGuardada = ciudades.some(l =>
        normalizar(l.nombre).includes(normalizar(texBusq)) ||
        normalizar(l.pais_nombre).includes(normalizar(texBusq))
      )
      return (
        <div className="lugares-lista-vacia">
          <span>Sin resultados para «{texBusq}»</span>
          {!yaGuardada && onAnadirCiudad && (
            <button className="lugares-lista-vacia-btn"
              onClick={() => onAnadirCiudad(texBusq)}>
              Añadir «{texBusq}»
            </button>
          )}
        </div>
      )
    }
    return (
      <div className="lugares-lista-vacia">
        <span>{ciudadesAno.length === 0 && ciudades.length > 0 ? 'Sin ciudades antes de este año' : 'Aún no has añadido ciudades'}</span>
      </div>
    )
  }

  const texto = busqueda.trim()
  const plegados = !texto ? colapsados
    : plegadosBusqueda.texto === texto ? plegadosBusqueda.codigos : []
  const guardarColapsados = (codigos) => {
    setColapsados(codigos)
    try { localStorage.setItem(CLAVE_COLAPSADOS, JSON.stringify(codigos)) } catch {}
  }
  const alternarGrupo = (codigo, grupoEl) => {
    const codigos = plegados.includes(codigo)
      ? plegados.filter(c => c !== codigo)
      : [...plegados, codigo]
    if (texto) setPlegadosBusqueda({ texto, codigos })
    else guardarColapsados(codigos)
    // Si la cabecera estaba fijada arriba, al plegar el grupo quedaría fuera de la vista
    requestAnimationFrame(() => grupoEl.scrollIntoView({ block: 'nearest' }))
  }
  const visibles = gruposOrdenados.map(g => g.alpha2)
  const todosExpandidos = visibles.every(c => !plegados.includes(c))
  const alternarTodos = () => guardarColapsados(todosExpandidos
    ? [...new Set([...colapsados, ...visibles])]
    : colapsados.filter(c => !visibles.includes(c)))

  return (
    <div className="travel-lista-ciudades">
      {!texto && (
        <button type="button" className="travel-plegar-todo" onClick={alternarTodos}>
          {todosExpandidos ? 'Contraer todo' : 'Expandir todo'}
        </button>
      )}
      {gruposOrdenados.map(g => {
        const expandido = !plegados.includes(g.alpha2)
        const idCiudades = `${idBase}-${g.alpha2}`
        return (
        <div key={g.nombre} className="travel-grupo-pais">
          <button type="button" className="travel-grupo-titulo"
            aria-expanded={expandido} aria-controls={idCiudades}
            onClick={e => alternarGrupo(g.alpha2, e.currentTarget.parentElement)}>
            <Bandera alpha2={g.alpha2} size={18} />
            <span className="travel-grupo-nombre">{g.nombre} · {g.ciudades.length}</span>
            <span className="material-icons travel-grupo-chevron" aria-hidden="true">chevron_right</span>
          </button>
          <div id={idCiudades} hidden={!expandido}>
          {g.ciudades.map(l => (
            <div key={l.id} className="lugar-card" title={tituloVisita(l)}>
              <div className="lugar-card-icono">
                <span className="material-icons" aria-hidden="true">
                  {coordsValidas(l.lat, l.lng) ? 'location_city' : 'location_off'}
                </span>
              </div>
              <div className="lugar-card-info">
                <p className="lugar-card-nombre">{l.nombre}</p>
                {!coordsValidas(l.lat, l.lng) && (
                  <div className="lf-sin-ubicacion">
                    <span className="lf-sin-ubicacion-texto">Sin ubicación válida en el mapa</span>
                    <button type="button" className="lf-corregir-btn"
                      onClick={() => onCorregir && onCorregir(l)}>
                      Corregir
                    </button>
                  </div>
                )}
              </div>
              {l.etiqueta && !/^\d{4}$/.test(l.etiqueta) && <span className="lugar-card-pill">{l.etiqueta}</span>}
              <div className="lugar-card-acciones">
                <button className="lugar-card-btn" title="Editar" onClick={() => onEditar(l)}>
                  <span className="material-icons" aria-hidden="true">edit</span>
                </button>
                <button className="lugar-card-btn lugar-card-btn--danger" title="Eliminar"
                  onClick={() => onEliminar(l)}>
                  <span className="material-icons" aria-hidden="true">delete_outline</span>
                </button>
              </div>
            </div>
          ))}
          </div>
        </div>
        )
      })}
    </div>
  )
}

// ── Hook: panel resizable ─────────────────────────────────────────────────────

function usePanelResize(panelRef, panelWidth, setPanelWidth) {
  const dragRef = useRef(null)

  const onMouseDown = useCallback((e) => {
    e.preventDefault()
    const startX = e.clientX
    const startW = panelWidth

    const onMove = (ev) => {
      const delta = startX - ev.clientX // drag left border rightward reduces width
      const newW = Math.min(420, Math.max(220, startW + delta))
      setPanelWidth(newW)
    }
    const onUp = () => {
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
      try { localStorage.setItem('mtmh_travel_panel_w', String(panelWidth)) } catch {}
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
    dragRef.current = { onMove, onUp }
  }, [panelWidth, setPanelWidth])

  const onKeyDown = useCallback((e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      setPanelWidth(w => { const nw = Math.max(220, w - 20); try { localStorage.setItem('mtmh_travel_panel_w', String(nw)) } catch {} return nw })
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      setPanelWidth(w => { const nw = Math.min(420, w + 20); try { localStorage.setItem('mtmh_travel_panel_w', String(nw)) } catch {} return nw })
    }
  }, [setPanelWidth])

  const onDblClick = useCallback(() => {
    setPanelWidth(260)
    try { localStorage.setItem('mtmh_travel_panel_w', '260') } catch {}
  }, [setPanelWidth])

  return { onMouseDown, onKeyDown, onDblClick }
}

// ── Vista Países ──────────────────────────────────────────────────────────────

function VistaPaises({ lugares, anioSel, setAnioSel, playando, setPlayando, playRef,
  panelCollapsed, setPanelCollapsed, panelWidth, setPanelWidth, panelFloating,
  onEditar, onEliminar, busqueda, setBusqueda,
  continenteSel, setContinenteSel, visitadosPorCont,
  onAnadirPais, onAnadirCiudad }) {
  const [paisFocused, setPaisFocused] = useState(null)
  useEffect(() => { setPaisFocused(null) }, [continenteSel])
  const panelRef = useRef(null)
  const { onMouseDown, onKeyDown, onDblClick } = usePanelResize(panelRef, panelWidth, setPanelWidth)

  const anios = lugares.map(l => l.anio).filter(Boolean)
  const aniosUnicos = new Set(anios)
  const minAnio = anios.length > 0 ? Math.min(...anios) : new Date().getFullYear()
  const maxAnio = new Date().getFullYear()
  const sliderDisabled = aniosUnicos.size <= 1

  useEffect(() => {
    if (!playando) return
    playRef.current = setInterval(() => {
      setAnioSel(prev => {
        if (prev >= maxAnio) { setPlayando(false); return maxAnio }
        return prev + 1
      })
    }, 600)
    return () => clearInterval(playRef.current)
  }, [playando, maxAnio, setAnioSel, setPlayando, playRef])

  // Título del panel con info de continente
  const contSet = continenteSel ? (PAISES_POR_CONT[continenteSel] || new Set()) : null
  const paisesMapa = {}
  for (const l of lugares) {
    if (!paisesMapa[l.pais_codigo]) paisesMapa[l.pais_codigo] = true
  }
  const totalVisitados = Object.keys(paisesMapa).length
  const contVisitados = contSet ? Object.keys(paisesMapa).filter(a2 => contSet.has(a2)).length : totalVisitados
  const contTotal = contSet ? (PAISES_POR_CONT[continenteSel]?.size || 0) : TOTAL_PAISES
  const panelTitulo = continenteSel
    ? `${CONTINENTES[continenteSel]} · ${contVisitados} de ${contTotal} países`
    : `Países visitados · ${totalVisitados}`

  const panelStyle = panelFloating
    ? {}
    : { width: panelCollapsed ? 40 : panelWidth }

  return (
    <div className="travel-contenido">
      <div className="travel-mapa-col">
        <ContinentePills
          continenteSel={continenteSel}
          setContinenteSel={setContinenteSel}
          visitadosPorCont={visitadosPorCont}
        />
        <MapaMundi
          lugares={lugares}
          anioSeleccionado={anioSel}
          modo="paises"
          paisFocused={paisFocused}
          onPaisClick={a2 => setPaisFocused(prev => prev === a2 ? null : a2)}
          onVerTodo={() => setPaisFocused(null)}
          continenteBounds={continenteSel}
        />
        <div className={`mapa-timeline${sliderDisabled ? ' mapa-timeline--desactivado' : ''}`}>
          <button className="mapa-play-btn" disabled={sliderDisabled}
            onClick={() => {
              if (playando) { clearInterval(playRef.current); setPlayando(false) }
              else { if (anioSel >= maxAnio) setAnioSel(minAnio); setPlayando(true) }
            }}
            aria-label={playando ? 'Pausar' : 'Reproducir'}>
            <span className="material-icons" aria-hidden="true">{playando ? 'pause' : 'play_arrow'}</span>
          </button>
          <span className="mapa-timeline-anio">{anioSel}</span>
          <input type="range" className="mapa-timeline-slider"
            min={minAnio} max={maxAnio} value={anioSel} disabled={sliderDisabled}
            onChange={e => setAnioSel(Number(e.target.value))} aria-label="Año" />
        </div>
        {sliderDisabled && (
          <p className="mapa-timeline-hint">
            {aniosUnicos.size === 0 ? 'Añade fechas de visita para activar' : 'Solo un año registrado'}
          </p>
        )}
      </div>

      <div
        ref={panelRef}
        className={`travel-panel${panelCollapsed ? ' travel-panel--collapsed' : ''}${panelFloating ? ' travel-panel--floating' : ''}`}
        style={panelStyle}
      >
        {/* Handle de redimensionado */}
        {!panelCollapsed && !panelFloating && (
          <div
            className="travel-panel-resize-handle"
            onMouseDown={onMouseDown}
            onDoubleClick={onDblClick}
            onKeyDown={onKeyDown}
            tabIndex={0}
            role="separator"
            aria-label="Redimensionar panel"
            aria-orientation="vertical"
          />
        )}
        <div className="travel-panel-header">
          <div className="travel-panel-titulo-wrap">
            <span className="travel-panel-titulo">{panelTitulo}</span>
          </div>
          <button className="travel-panel-toggle"
            onClick={() => {
              const v = !panelCollapsed
              setPanelCollapsed(v)
              try { localStorage.setItem('mtmh_travel_panel_v2', String(v)) } catch {}
            }}
            aria-label={panelCollapsed ? 'Mostrar lista' : 'Plegar lista'}
            aria-expanded={!panelCollapsed}>
            {panelCollapsed && <span className="travel-panel-toggle-label">Lista</span>}
            <span className="material-icons" aria-hidden="true">
              {panelCollapsed ? 'chevron_left' : 'chevron_right'}
            </span>
          </button>
        </div>
        {!panelCollapsed && (
          <>
            <div className="travel-panel-busqueda">
              <div className="lugares-busqueda">
                <span className="material-icons" aria-hidden="true">search</span>
                <input className="lugares-busqueda-input" type="text"
                  placeholder="Buscar país…" value={busqueda}
                  onChange={e => setBusqueda(e.target.value)} autoComplete="off" />
              </div>
            </div>
            <div className="travel-panel-cuerpo">
              <ListaPaises
                lugares={lugares}
                busqueda={busqueda}
                onEditar={onEditar}
                onEliminar={onEliminar}
                onSelectPais={a2 => setPaisFocused(prev => prev === a2 ? null : a2)}
                paisFocused={paisFocused}
                continenteSel={continenteSel}
                onAnadirPais={onAnadirPais}
                onAnadirCiudad={onAnadirCiudad}
              />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ── Vista Ciudades ────────────────────────────────────────────────────────────

function VistaCiudades({ lugares, anioSel, setAnioSel, playando, setPlayando, playRef,
  panelCollapsed, setPanelCollapsed, panelWidth, setPanelWidth, panelFloating,
  onEditar, onEliminar, onCorregir, busqueda, setBusqueda,
  continenteSel, setContinenteSel, visitadosPorCont,
  onAnadirCiudad }) {
  const [paisFocused, setPaisFocused] = useState(null)
  useEffect(() => { setPaisFocused(null) }, [continenteSel])
  const panelRef = useRef(null)
  const { onMouseDown, onKeyDown, onDblClick } = usePanelResize(panelRef, panelWidth, setPanelWidth)

  const ciudades = lugares.filter(l => (l.tipo ?? 'ciudad') === 'ciudad')
  const aniosCiudades = ciudades.map(l => l.anio).filter(Boolean)
  const aniosUnicos = new Set(aniosCiudades)
  const minAnio = aniosCiudades.length > 0 ? Math.min(...aniosCiudades) : new Date().getFullYear()
  const maxAnio = new Date().getFullYear()
  const sliderDisabled = aniosUnicos.size <= 1

  useEffect(() => {
    if (!playando) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reducedMotion) { setAnioSel(maxAnio); setPlayando(false); return }
    playRef.current = setInterval(() => {
      setAnioSel(prev => {
        if (prev >= maxAnio) { setPlayando(false); return maxAnio }
        return prev + 1
      })
    }, 700)
    return () => clearInterval(playRef.current)
  }, [playando, maxAnio, setAnioSel, setPlayando, playRef])

  const ciudadesVisibles = ciudades.filter(l => l.anio == null || l.anio <= anioSel)
  const nOcultas = ciudades.filter(l => l.anio != null && l.anio > anioSel).length
  const nSinAnio = ciudades.filter(l => !l.anio).length
  const nTotal = ciudades.length
  const nVisible = ciudadesVisibles.length
  const panelTitulo = sliderDisabled || nVisible === nTotal
    ? `Ciudades · ${nTotal}`
    : `Ciudades · ${nVisible} de ${nTotal}`
  const panelSubtitulo = (() => {
    const partes = []
    if (!sliderDisabled && nOcultas > 0) partes.push(`${nOcultas} posterior${nOcultas !== 1 ? 'es' : ''} a ${anioSel}`)
    if (nSinAnio > 0) partes.push(`${nSinAnio} sin fecha`)
    return partes.join(' · ')
  })()

  const panelStyle = panelFloating
    ? {}
    : { width: panelCollapsed ? 40 : panelWidth }

  return (
    <div className="travel-contenido">
      <div className="travel-mapa-col">
        <ContinentePills
          continenteSel={continenteSel}
          setContinenteSel={setContinenteSel}
          visitadosPorCont={visitadosPorCont}
        />
        <MapaMundi lugares={lugares} anioSeleccionado={anioSel} modo="ciudades" continenteBounds={continenteSel}
          paisFocused={paisFocused}
          onPaisClick={a2 => setPaisFocused(prev => prev === a2 ? null : a2)}
          onVerTodo={() => setPaisFocused(null)} />
        <div className={`mapa-timeline${sliderDisabled ? ' mapa-timeline--desactivado' : ''}`}>
          <button className="mapa-play-btn" disabled={sliderDisabled}
            onClick={() => {
              if (playando) { clearInterval(playRef.current); setPlayando(false) }
              else { if (anioSel >= maxAnio) setAnioSel(minAnio); setPlayando(true) }
            }}
            aria-label={playando ? 'Pausar' : 'Reproducir'}>
            <span className="material-icons" aria-hidden="true">{playando ? 'pause' : 'play_arrow'}</span>
          </button>
          <span className="mapa-timeline-anio">{anioSel}</span>
          <input type="range" className="mapa-timeline-slider"
            min={minAnio} max={maxAnio} value={anioSel} disabled={sliderDisabled}
            onChange={e => setAnioSel(Number(e.target.value))} aria-label="Año" />
        </div>
        {sliderDisabled && (
          <p className="mapa-timeline-hint">
            {aniosUnicos.size === 0 ? 'Añade fechas de visita para activar' : 'Solo un año registrado'}
          </p>
        )}
      </div>

      <div
        ref={panelRef}
        className={`travel-panel${panelCollapsed ? ' travel-panel--collapsed' : ''}${panelFloating ? ' travel-panel--floating' : ''}`}
        style={panelStyle}
      >
        {!panelCollapsed && !panelFloating && (
          <div
            className="travel-panel-resize-handle"
            onMouseDown={onMouseDown}
            onDoubleClick={onDblClick}
            onKeyDown={onKeyDown}
            tabIndex={0}
            role="separator"
            aria-label="Redimensionar panel"
            aria-orientation="vertical"
          />
        )}
        <div className="travel-panel-header">
          <div className="travel-panel-titulo-wrap">
            <span className="travel-panel-titulo">{panelTitulo}</span>
            {panelSubtitulo && <span className="travel-panel-subtitulo">{panelSubtitulo}</span>}
          </div>
          <button className="travel-panel-toggle"
            onClick={() => {
              const v = !panelCollapsed
              setPanelCollapsed(v)
              try { localStorage.setItem('mtmh_travel_panel_v2', String(v)) } catch {}
            }}
            aria-label={panelCollapsed ? 'Mostrar lista' : 'Plegar lista'}
            aria-expanded={!panelCollapsed}>
            {panelCollapsed && <span className="travel-panel-toggle-label">Lista</span>}
            <span className="material-icons" aria-hidden="true">
              {panelCollapsed ? 'chevron_left' : 'chevron_right'}
            </span>
          </button>
        </div>
        {!panelCollapsed && (
          <>
            <div className="travel-panel-busqueda">
              <div className="lugares-busqueda">
                <span className="material-icons" aria-hidden="true">search</span>
                <input className="lugares-busqueda-input" type="text"
                  placeholder="Buscar ciudad o país…" value={busqueda}
                  onChange={e => setBusqueda(e.target.value)} autoComplete="off" />
              </div>
            </div>
            <div className="travel-panel-cuerpo">
              <ListaCiudades
                lugares={lugares}
                anioSel={anioSel}
                busqueda={busqueda}
                onEditar={onEditar}
                onEliminar={onEliminar}
                onCorregir={onCorregir || onEditar}
                continenteSel={continenteSel}
                onAnadirCiudad={onAnadirCiudad}
              />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────

export default function MyTravel() {
  const location = useLocation()
  const navigate = useNavigate()
  const { logout } = useAuth()
  const { lugares, cargando: cargandoLugares, crear, editar, eliminar } = useLugares()

  const vista = location.pathname.startsWith('/travel/ciudades') ? 'ciudades' : 'paises'

  const [anioSel, setAnioSel] = useState(new Date().getFullYear())
  const [playando, setPlayando] = useState(false)
  const playRef = useRef(null)

  const [form, setForm] = useState(null)
  const [fabMenuOpen, setFabMenuOpen] = useState(false)
  const fabBtnRef = useRef(null)
  const fabMenuRef = useRef(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [etiquetasFiltro, setEtiquetasFiltro] = useState(new Set())
  const [avisoGuardado, setAvisoGuardado] = useState('')
  const [confirmEliminar, setConfirmEliminar] = useState(null)

  const [panelCollapsed, setPanelCollapsed] = useState(() => {
    try { return localStorage.getItem('mtmh_travel_panel_v2') === 'true' } catch { return false }
  })
  const [panelWidth, setPanelWidth] = useState(() => {
    try {
      const v = parseInt(localStorage.getItem('mtmh_travel_panel_w'))
      return isFinite(v) ? Math.min(420, Math.max(220, v)) : 260
    } catch { return 260 }
  })

  // Sidebar: icon-only por defecto en desktop (nueva key mtmh_travel_menu_v2)
  const [sidebarExpanded, setSidebarExpanded] = useState(() => {
    try { return localStorage.getItem('mtmh_travel_menu_v2') === 'true' } catch { return false }
  })

  // Panel flotante en viewports < 1100px
  const [panelFloating, setPanelFloating] = useState(
    () => window.matchMedia('(max-width: 1099px)').matches
  )
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1099px)')
    const handler = e => setPanelFloating(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  // Continente seleccionado (compartido entre vistas)
  const [continenteSel, setContinenteSel] = useState(null)

  useEffect(() => { setBusqueda('') }, [vista])
  useEffect(() => {
    setPlayando(false)
    clearInterval(playRef.current)
  }, [vista]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (fabMenuOpen && fabMenuRef.current) {
      const items = fabMenuRef.current.querySelectorAll('[role="menuitem"]')
      if (items.length > 0) items[items.length - 1].focus()
    }
  }, [fabMenuOpen])

  const handleFabMenuKeyDown = useCallback((e) => {
    if (e.key === 'Escape') {
      setFabMenuOpen(false)
      fabBtnRef.current?.focus()
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const items = Array.from(fabMenuRef.current?.querySelectorAll('[role="menuitem"]') || [])
      const idx = items.indexOf(document.activeElement)
      const next = e.key === 'ArrowUp'
        ? (idx <= 0 ? items.length - 1 : idx - 1)
        : (idx >= items.length - 1 ? 0 : idx + 1)
      items[next]?.focus()
    }
  }, [])

  // ── Stats ──────────────────────────────────────────────────────────────────
  const paisesVisitadosSet = new Set()
  const paisesConAnio = new Set()
  for (const l of lugares) {
    paisesVisitadosSet.add(l.pais_codigo)
    if (l.anio != null) paisesConAnio.add(l.pais_codigo)
  }
  const nPaises = paisesVisitadosSet.size
  const nCiudades = lugares.filter(l => (l.tipo ?? 'ciudad') === 'ciudad').length
  const nPaisesSinAnio = [...paisesVisitadosSet].filter(a2 => !paisesConAnio.has(a2)).length

  // Stats que siguen el slider (año ≤ anioSel)
  const paisesHastaAnio = new Set()
  for (const l of lugares) {
    if (l.anio == null || l.anio <= anioSel) paisesHastaAnio.add(l.pais_codigo)
  }
  const nPaisesVisitados = paisesHastaAnio.size
  const nCiudadesAno = lugares.filter(l => (l.tipo ?? 'ciudad') === 'ciudad' && (l.anio == null || l.anio <= anioSel)).length
  const porcentajeMundo = (nPaisesVisitados / TOTAL_PAISES) * 100

  // Nuevos este año: primera visita = anioSel
  const nNuevosAnio = (() => {
    const primeros = {}
    for (const l of lugares) {
      if (l.anio == null) continue
      if (primeros[l.pais_codigo] == null || l.anio < primeros[l.pais_codigo]) {
        primeros[l.pais_codigo] = l.anio
      }
    }
    return Object.values(primeros).filter(a => a === anioSel).length
  })()

  // Visitados por continente (hasta anioSel)
  const visitadosPorCont = {}
  for (const a2 of paisesHastaAnio) {
    const info = PAISES_POR_A2[a2]
    if (info?.cont) visitadosPorCont[info.cont] = (visitadosPorCont[info.cont] || 0) + 1
  }

  const sinAnio = lugares.filter(l => !l.anio && !l.fecha_visita).length
  const ciudadesConAnio = lugares.filter(l => (l.tipo ?? 'ciudad') === 'ciudad' && l.anio)
  const aniosTodosSet = new Set(lugares.map(l => l.anio).filter(Boolean))
  const headerPlayDisabled = vista === 'ciudades'
    ? new Set(ciudadesConAnio.map(l => l.anio)).size <= 1
    : aniosTodosSet.size <= 1

  // ── Etiquetas ──────────────────────────────────────────────────────────────
  const etiquetasMap = {}
  for (const l of lugares) {
    if (l.etiqueta) etiquetasMap[l.etiqueta] = (etiquetasMap[l.etiqueta] || 0) + 1
  }
  const etiquetas = Object.entries(etiquetasMap).map(([et, count]) => ({ etiqueta: et, count }))

  const onToggleEtiqueta = (et) => {
    setEtiquetasFiltro(prev => {
      if (et === null) return new Set()
      const next = new Set(prev); next.has(et) ? next.delete(et) : next.add(et); return next
    })
  }

  const mostrarAviso = (texto) => {
    setAvisoGuardado(texto)
    setTimeout(() => setAvisoGuardado(''), 2500)
  }

  // ── CRUD ───────────────────────────────────────────────────────────────────
  const handleGuardar = async (datos, cerrar) => {
    try {
      const { id, ...resto } = datos
      if (id) await editar(id, resto)
      else await crear(datos)
      mostrarAviso(`${datos.tipo === 'pais' ? 'País' : 'Ciudad'} guardada`)
      if (cerrar) setForm(null)
      return {}
    } catch (e) {
      return { error: e.message || 'Error guardando' }
    }
  }

  const handleEditar = (l) => {
    setForm({ tipo: l.tipo ?? 'ciudad', modo: 'editar', lugar: l })
    setFabMenuOpen(false)
  }

  const handleEliminar = (l) => setConfirmEliminar(l)

  const confirmarEliminar = async () => {
    if (!confirmEliminar) return
    try { await eliminar(confirmEliminar.id); mostrarAviso('Eliminado') } catch {}
    setConfirmEliminar(null)
  }

  const toggleSidebar = (expanded) => {
    setSidebarExpanded(expanded)
    try { localStorage.setItem('mtmh_travel_menu_v2', String(expanded)) } catch {}
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  const pillBase = `${nPaises} ${nPaises === 1 ? 'país' : 'países'} · ${nCiudades} ${nCiudades === 1 ? 'ciudad' : 'ciudades'}`
  const isIconOnly = !sidebarExpanded

  const handleAnadirCiudad = useCallback((queryText) => {
    setForm({ tipo: 'ciudad', modo: 'crear', lugar: {}, queryInicial: queryText })
  }, [])
  const handleAnadirPais = useCallback((alpha2, nombre) => {
    setForm({ tipo: 'pais', modo: 'crear', lugar: {}, paisInicial: { alpha2, nombre } })
  }, [])
  const handleCorregir = useCallback((l) => {
    setForm({ tipo: l.tipo ?? 'ciudad', modo: 'editar', lugar: l, modoCorregir: true, queryInicial: l.nombre })
  }, [])

  const vistaProps = {
    lugares, anioSel, setAnioSel, playando, setPlayando, playRef,
    panelCollapsed, setPanelCollapsed, panelWidth, setPanelWidth, panelFloating,
    onEditar: handleEditar, onEliminar: handleEliminar, onCorregir: handleCorregir,
    busqueda, setBusqueda,
    continenteSel, setContinenteSel, visitadosPorCont,
    onAnadirCiudad: handleAnadirCiudad,
    onAnadirPais: handleAnadirPais,
  }

  return (
    <AppLayout
      rail={<Rail />}
      sidebarOpen={sidebarOpen}
      onCloseSidebar={() => setSidebarOpen(false)}
      sidebar={
        <SidebarMyTravel
          etiquetas={etiquetas}
          etiquetasFiltro={etiquetasFiltro}
          onToggleEtiqueta={onToggleEtiqueta}
          onLogout={logout}
          nPaises={nPaises}
          nCiudades={nCiudades}
          onCollapseMenu={() => toggleSidebar(false)}
          iconOnly={isIconOnly}
          onExpand={() => toggleSidebar(true)}
        />
      }
      sidebarIconOnly={isIconOnly}
    >
      <div className="lugares-page">
        {/* ── Cabecera sticky ── */}
        <div className="lugares-sticky">
          <div className="lugares-header">
            <button
              className="lugares-header-back lugares-header-back--desktop-hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menú">
              <span className="material-icons" aria-hidden="true">menu</span>
            </button>

            <div className="lugares-header-title-wrap">
              <h1 className="lugares-header-title">MyTravel</h1>
              {!cargandoLugares && lugares.length > 0 && (
                <span className="lugares-header-pill">
                  {pillBase}{sinAnio > 0 && <span className="lugares-header-pill-nota"> · {sinAnio} sin fecha</span>}
                </span>
              )}
            </div>

            <button className="lugares-header-btn"
              onClick={() => setPlayando(p => !p)}
              aria-label={playando ? 'Pausar animación' : 'Reproducir animación'}
              disabled={headerPlayDisabled}>
              <span className="material-icons" aria-hidden="true">
                {playando ? 'pause_circle' : 'play_circle'}
              </span>
            </button>
          </div>

          {/* Mobile tabs */}
          <div className="lugares-tabs lugares-tabs--mobile">
            <button
              className={`lugares-tab-btn${vista === 'paises' ? ' lugares-tab-btn--activo' : ''}`}
              onClick={() => navigate('/travel')}>
              <span className="material-icons" aria-hidden="true">flag</span>
              Países
            </button>
            <button
              className={`lugares-tab-btn${vista === 'ciudades' ? ' lugares-tab-btn--activo' : ''}`}
              onClick={() => navigate('/travel/ciudades')}>
              <span className="material-icons" aria-hidden="true">location_city</span>
              Ciudades
            </button>
          </div>
        </div>

        {/* ── Tarjetas de estadísticas ── */}
        {!cargandoLugares && lugares.length > 0 && (
          <StatsRow
            nPaisesVisitados={nPaisesVisitados}
            nPaisesSinAnio={nPaisesSinAnio}
            nCiudades={nCiudadesAno}
            porcentajeMundo={porcentajeMundo}
            nNuevosAnio={nNuevosAnio}
            anioSel={anioSel}
          />
        )}

        {/* ── Contenido ── */}
        <div className="lugares-contenido">
          {cargandoLugares ? (
            <div className="lugares-spinner">Cargando…</div>
          ) : vista === 'paises' ? (
            <VistaPaises {...vistaProps} />
          ) : (
            <VistaCiudades {...vistaProps} />
          )}
        </div>

        {/* ── FAB ── */}
        <div className="travel-fab-container" style={{ zIndex: fabMenuOpen ? 60 : 50 }}>
          {fabMenuOpen && (
            <div
              ref={fabMenuRef}
              className="travel-fab-menu"
              role="menu"
              aria-label="Opciones de añadir"
              onKeyDown={handleFabMenuKeyDown}
            >
              {vista === 'ciudades' ? (
                <>
                  <button className="travel-fab-menu-item" role="menuitem" tabIndex={-1}
                    onClick={() => { setForm({ tipo: 'pais', modo: 'crear', lugar: {} }); setFabMenuOpen(false) }}>
                    <span className="material-icons" aria-hidden="true">flag</span>
                    Añadir país
                  </button>
                  <button className="travel-fab-menu-item" role="menuitem" tabIndex={-1}
                    onClick={() => { setForm({ tipo: 'ciudad', modo: 'crear', lugar: {} }); setFabMenuOpen(false) }}>
                    <span className="material-icons" aria-hidden="true">location_city</span>
                    Añadir ciudad
                  </button>
                </>
              ) : (
                <>
                  <button className="travel-fab-menu-item" role="menuitem" tabIndex={-1}
                    onClick={() => { setForm({ tipo: 'ciudad', modo: 'crear', lugar: {} }); setFabMenuOpen(false) }}>
                    <span className="material-icons" aria-hidden="true">location_city</span>
                    Añadir ciudad
                  </button>
                  <button className="travel-fab-menu-item" role="menuitem" tabIndex={-1}
                    onClick={() => { setForm({ tipo: 'pais', modo: 'crear', lugar: {} }); setFabMenuOpen(false) }}>
                    <span className="material-icons" aria-hidden="true">flag</span>
                    Añadir país
                  </button>
                </>
              )}
            </div>
          )}
          <button
            ref={fabBtnRef}
            className="travel-fab"
            onClick={() => setFabMenuOpen(o => !o)}
            aria-label={fabMenuOpen ? 'Cerrar menú' : 'Añadir lugar'}
            aria-expanded={fabMenuOpen}
            aria-haspopup="menu"
          >
            <span className="material-icons" aria-hidden="true">{fabMenuOpen ? 'close' : 'add'}</span>
            <span className="travel-fab-label">{fabMenuOpen ? 'Cerrar' : 'Añadir'}</span>
          </button>
        </div>
        {fabMenuOpen && (
          <div style={{ position: 'fixed', inset: 0, zIndex: 59 }}
            onClick={() => setFabMenuOpen(false)} aria-hidden="true" />
        )}

        {/* ── Formularios ── */}
        {form?.tipo === 'ciudad' && (
          <LugarCiudadForm form={form} onClose={() => setForm(null)}
            onGuardar={handleGuardar} lugares={lugares} />
        )}
        {form?.tipo === 'pais' && (
          <LugarPaisForm form={form} onClose={() => setForm(null)}
            onGuardar={handleGuardar} lugares={lugares} />
        )}

        {/* ── Confirmar eliminación ── */}
        {confirmEliminar && (
          <div className="lugar-modal-overlay"
            onClick={e => e.target === e.currentTarget && setConfirmEliminar(null)}>
            <div className="lugar-modal" role="dialog" aria-modal="true" style={{ maxWidth: 360 }}>
              <h2 className="lugar-modal-titulo">¿Eliminar?</h2>
              <p style={{ margin: 0, fontSize: '0.9375rem', color: 'var(--color-text-muted)' }}>
                Se eliminará <strong>{confirmEliminar.nombre}</strong>. Esta acción no se puede deshacer.
              </p>
              <div className="lugar-modal-acciones">
                <button className="lugar-modal-btn lugar-modal-btn--cancelar"
                  onClick={() => setConfirmEliminar(null)}>Cancelar</button>
                <button className="lugar-modal-btn"
                  style={{ background: 'var(--color-danger)', color: '#fff', border: 'none', borderRadius: 'var(--r-sm)' }}
                  onClick={confirmarEliminar}>Eliminar</button>
              </div>
            </div>
          </div>
        )}

        {/* ── Aviso guardado ── */}
        {avisoGuardado && (
          <div className="lf-aviso-guardado" aria-live="polite">
            <span className="material-icons" aria-hidden="true">check_circle</span>
            {avisoGuardado}
          </div>
        )}
      </div>
    </AppLayout>
  )
}



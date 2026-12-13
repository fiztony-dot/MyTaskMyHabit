import { useEffect, useRef, useState } from 'react'
import { geoNaturalEarth1, geoPath } from 'd3-geo'
import { zoom, zoomIdentity } from 'd3-zoom'
import { select } from 'd3-selection'
import { feature } from 'topojson-client'
import { PAISES_POR_NUM } from '../../data/paises'

const W = 960
const H = 540

// Singleton: evita descargar el TopoJSON más de una vez
let _worldTopo = null
let _worldPromise = null
function getWorldTopo() {
  if (_worldTopo) return Promise.resolve(_worldTopo)
  if (_worldPromise) return _worldPromise
  _worldPromise = fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json')
    .then(r => r.json())
    .then(d => { _worldTopo = d; _worldPromise = null; return d })
  return _worldPromise
}

// lppInfo = { lppConAnio: {alpha2: [años]}, paisesSinAnioSolo: Set<alpha2> }
function clasePais(alpha2, lppInfo, anioSel) {
  if (!alpha2) return 'mapa-pais--pendiente'
  const { lppConAnio, paisesSinAnioSolo } = lppInfo
  const anios = lppConAnio[alpha2]
  if (!anios || anios.length === 0) {
    // País visitado pero sin año conocido → siempre pintado como "antes"
    return paisesSinAnioSolo.has(alpha2) ? 'mapa-pais--sin-anio' : 'mapa-pais--pendiente'
  }
  const min = Math.min(...anios)
  if (min < anioSel)  return 'mapa-pais--antes'
  if (min <= anioSel) return 'mapa-pais--actual'
  return 'mapa-pais--pendiente'
}

export default function MapaMundi({ lugares = [], anioSeleccionado, onPaisClick }) {
  const svgRef  = useRef(null)
  const gRef    = useRef(null)
  const zoomRef = useRef(null)
  const lppRef  = useRef({ lppConAnio: {}, paisesSinAnioSolo: new Set() })
  const [tooltip, setTooltip] = useState(null)
  const [cargando, setCargando] = useState(true)

  // Reconstruir lookups en cada render para que el tooltip siempre sea fresco
  const lppConAnio = {}
  const todosLosAlpha2SinAnio = new Set()
  for (const l of lugares) {
    if (l.anio != null) {
      if (!lppConAnio[l.pais_codigo]) lppConAnio[l.pais_codigo] = []
      lppConAnio[l.pais_codigo].push(l.anio)
    } else {
      todosLosAlpha2SinAnio.add(l.pais_codigo)
    }
  }
  // paisesSinAnioSolo: países que tienen al menos un lugar sin año Y ningún lugar con año
  const paisesSinAnioSolo = new Set(
    [...todosLosAlpha2SinAnio].filter(a2 => !lppConAnio[a2])
  )
  lppRef.current = { lppConAnio, paisesSinAnioSolo }

  // ── Configurar zoom (una sola vez) ──────────────────────────────────────────
  useEffect(() => {
    const svgEl = svgRef.current
    if (!svgEl) return

    const zoomBehavior = zoom()
      .scaleExtent([1, 8])
      .on('zoom', (event) => {
        if (gRef.current) select(gRef.current).attr('transform', event.transform)
      })

    select(svgEl).call(zoomBehavior)
    zoomRef.current = zoomBehavior

    return () => { select(svgEl).on('.zoom', null) }
  }, [])

  // ── Dibujar/actualizar mapa ─────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false

    getWorldTopo().then(topo => {
      if (cancelled || !svgRef.current) return
      const svg = select(svgRef.current)
      const geo = feature(topo, topo.objects.countries)

      const projection = geoNaturalEarth1().scale(153).translate([W / 2, H / 2])
      const pathGen    = geoPath().projection(projection)

      let g = svg.select('g.mapa-g')
      const esNuevo = g.empty()

      if (esNuevo) {
        g = svg.append('g').attr('class', 'mapa-g')
        gRef.current = g.node()

        g.append('path')
          .attr('class', 'mapa-esfera')
          .datum({ type: 'Sphere' })
          .attr('d', pathGen)

        g.selectAll('.mapa-pais')
          .data(geo.features, d => d.id)
          .enter()
          .append('path')
          .attr('class', 'mapa-pais mapa-pais--pendiente')
          .attr('d', pathGen)
          .on('mouseenter', function(event, d) {
            const info = PAISES_POR_NUM[+d.id]
            if (!info) return
            const { alpha2, nombre } = info
            const cur = lppRef.current
            const count = lugares.filter(l => l.pais_codigo === alpha2).length
            const anios = cur.lppConAnio[alpha2] || []
            const minAnio = anios.length > 0 ? Math.min(...anios) : null
            const soloSinAnio = cur.paisesSinAnioSolo.has(alpha2)
            setTooltip({
              x: event.clientX, y: event.clientY,
              nombre,
              visitado: count > 0,
              count,
              minAnio,
              soloSinAnio,
            })
          })
          .on('mousemove', function(event) {
            setTooltip(t => t ? { ...t, x: event.clientX, y: event.clientY } : null)
          })
          .on('mouseleave', () => setTooltip(null))
          .on('click', (event, d) => {
            const info = PAISES_POR_NUM[+d.id]
            if (info && onPaisClick) onPaisClick(info.alpha2, info.nombre)
          })
      }

      // Actualizar clases de color
      const curLpp = lppRef.current
      g.selectAll('.mapa-pais')
        .attr('class', d => {
          const info = PAISES_POR_NUM[+d.id]
          return `mapa-pais ${clasePais(info?.alpha2, curLpp, anioSeleccionado)}`
        })

      // Puntos de ciudades: mostrar siempre los sin año, los con año según slider
      const conCoords = lugares.filter(l =>
        l.lat != null && l.lng != null &&
        (l.anio == null || l.anio <= anioSeleccionado)
      )
      const dots = g.selectAll('.mapa-ciudad').data(conCoords, d => d.id)

      dots.enter()
        .append('circle')
        .attr('class', 'mapa-ciudad')
        .attr('r', 4)
        .on('mouseenter', function(event, d) {
          setTooltip({
            x: event.clientX, y: event.clientY,
            nombre: d.nombre,
            subtitulo: d.anio
              ? `${d.pais_nombre} · ${d.anio}`
              : `${d.pais_nombre} · Sin fecha`,
            esCiudad: true,
          })
        })
        .on('mousemove', function(event) {
          setTooltip(t => t ? { ...t, x: event.clientX, y: event.clientY } : null)
        })
        .on('mouseleave', () => setTooltip(null))
        .merge(dots)
        .attr('cx', d => projection([+d.lng, +d.lat])?.[0] ?? -9999)
        .attr('cy', d => projection([+d.lng, +d.lat])?.[1] ?? -9999)

      dots.exit().remove()

      setCargando(false)
    }).catch(() => { if (!cancelled) setCargando(false) })

    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lugares, anioSeleccionado, onPaisClick])

  const zoomIn = () => {
    if (!zoomRef.current || !svgRef.current) return
    select(svgRef.current).transition().duration(300).call(zoomRef.current.scaleBy, 1.5)
  }
  const zoomOut = () => {
    if (!zoomRef.current || !svgRef.current) return
    select(svgRef.current).transition().duration(300).call(zoomRef.current.scaleBy, 1 / 1.5)
  }
  const resetZoom = () => {
    if (!zoomRef.current || !svgRef.current) return
    select(svgRef.current).transition().duration(500).call(zoomRef.current.transform, zoomIdentity)
  }

  return (
    <div className="mapa-wrapper">
      {cargando && (
        <div className="mapa-cargando" aria-live="polite">Cargando mapa…</div>
      )}

      <svg
        ref={svgRef}
        className="mapa-svg"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        aria-label="Mapa del mundo"
        role="img"
      />

      <div className="mapa-controls" aria-label="Controles de zoom">
        <button onClick={zoomIn}    className="mapa-ctrl-btn" aria-label="Acercar">
          <span className="material-icons" aria-hidden="true">add</span>
        </button>
        <button onClick={zoomOut}   className="mapa-ctrl-btn" aria-label="Alejar">
          <span className="material-icons" aria-hidden="true">remove</span>
        </button>
        <button onClick={resetZoom} className="mapa-ctrl-btn" aria-label="Restablecer zoom">
          <span className="material-icons" aria-hidden="true">fit_screen</span>
        </button>
      </div>

      {tooltip && (
        <div
          className="mapa-tooltip"
          style={{ left: tooltip.x + 14, top: tooltip.y - 50 }}
          role="tooltip"
          aria-live="polite"
        >
          <strong className="mapa-tooltip-titulo">{tooltip.nombre}</strong>
          {tooltip.esCiudad ? (
            <span className="mapa-tooltip-info">{tooltip.subtitulo}</span>
          ) : tooltip.visitado ? (
            <span className="mapa-tooltip-info">
              {tooltip.count} lugar{tooltip.count !== 1 ? 'es' : ''}
              {tooltip.soloSinAnio
                ? ' · Año: sin fecha'
                : tooltip.minAnio ? ` · desde ${tooltip.minAnio}` : ''}
            </span>
          ) : (
            <span className="mapa-tooltip-info mapa-tooltip-info--pendiente">Sin visitar</span>
          )}
        </div>
      )}
    </div>
  )
}

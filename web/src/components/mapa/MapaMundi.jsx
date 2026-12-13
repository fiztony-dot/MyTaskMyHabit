import { useEffect, useRef, useState } from 'react'
import { geoNaturalEarth1, geoPath } from 'd3-geo'
import { zoom, zoomIdentity } from 'd3-zoom'
import { select } from 'd3-selection'
import { feature } from 'topojson-client'
import { PAISES_POR_NUM } from '../../data/paises'
import { getWorldTopo } from '../../lib/worldTopo'

const W = 960
const H = 540

// Polígonos de ultramar a excluir de algunos países para evitar colorear regiones lejanas.
// La función recibe el centroide [lon, lat] del polígono y devuelve true si se debe omitir.
const OVERSEAS_SKIP = {
  250: ([lon, lat]) => lat < 20 && lon < -20, // Francia: excluir Guyana, Martinica, etc.
}

function filtrarUltramar(f) {
  const skipFn = OVERSEAS_SKIP[parseInt(f.id)]
  if (!skipFn || f.geometry?.type !== 'MultiPolygon') return f
  const coords = f.geometry.coordinates.filter(polygon => {
    const outer = polygon[0] || []
    if (outer.length === 0) return true
    const lon = outer.reduce((s, p) => s + p[0], 0) / outer.length
    const lat = outer.reduce((s, p) => s + p[1], 0) / outer.length
    return !skipFn([lon, lat])
  })
  if (coords.length === 0) return f
  return { ...f, geometry: { ...f.geometry, coordinates: coords } }
}

// lppInfo = { lppConAnio: {alpha2: [años]}, paisesSinAnioSolo: Set<alpha2> }
function clasePais(alpha2, lppInfo, anioSel) {
  if (!alpha2) return 'mapa-pais--pendiente'
  const { lppConAnio, paisesSinAnioSolo } = lppInfo
  const anios = lppConAnio[alpha2]
  if (!anios || anios.length === 0) {
    return paisesSinAnioSolo.has(alpha2) ? 'mapa-pais--sin-anio' : 'mapa-pais--pendiente'
  }
  const min = Math.min(...anios)
  if (min < anioSel)  return 'mapa-pais--antes'
  if (min <= anioSel) return 'mapa-pais--actual'
  return 'mapa-pais--pendiente'
}

/**
 * Props:
 *  lugares          – array de registros de lugares
 *  anioSeleccionado – año del slider (sólo se usa en modo 'paises')
 *  onPaisClick      – callback(alpha2, nombre) al clicar un país
 *  modo             – 'paises' | 'ciudades'  (default: 'paises')
 *  paisFocused      – alpha2 del país enfocado en modo paises (muestra sus dots)
 */
export default function MapaMundi({ lugares = [], anioSeleccionado, onPaisClick, modo = 'paises', paisFocused }) {
  const svgRef  = useRef(null)
  const gRef    = useRef(null)
  const zoomRef = useRef(null)
  const lppRef  = useRef({ lppConAnio: {}, paisesSinAnioSolo: new Set() })
  const projRef = useRef(null)
  const [tooltip, setTooltip] = useState(null)
  const [cargando, setCargando] = useState(true)

  // Reconstruir lookups en cada render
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
  const paisesSinAnioSolo = new Set(
    [...todosLosAlpha2SinAnio].filter(a2 => !lppConAnio[a2])
  )
  lppRef.current = { lppConAnio, paisesSinAnioSolo }

  // ── Configurar zoom (una sola vez) ──────────────────────────────────────────
  useEffect(() => {
    const svgEl = svgRef.current
    if (!svgEl) return

    const zoomBehavior = zoom()
      .scaleExtent([1, 16])
      .translateExtent([[0, 0], [W, H]])
      .wheelDelta(event => {
        if (event.ctrlKey) return -event.deltaY * 0.003
        return -Math.sign(event.deltaY) * Math.min(Math.abs(event.deltaY), 100) * 0.0015
      })
      .on('zoom', event => {
        if (gRef.current) select(gRef.current).attr('transform', event.transform)
      })

    select(svgEl)
      .call(zoomBehavior)
      .on('keydown.zoom', event => {
        if (!zoomRef.current) return
        const svg = select(svgEl)
        if (event.key === '+' || event.key === '=') {
          event.preventDefault()
          svg.transition().duration(200).call(zoomBehavior.scaleBy, 1.4)
        } else if (event.key === '-') {
          event.preventDefault()
          svg.transition().duration(200).call(zoomBehavior.scaleBy, 1 / 1.4)
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault()
          svg.transition().duration(100).call(zoomBehavior.translateBy, 60, 0)
        } else if (event.key === 'ArrowRight') {
          event.preventDefault()
          svg.transition().duration(100).call(zoomBehavior.translateBy, -60, 0)
        } else if (event.key === 'ArrowUp') {
          event.preventDefault()
          svg.transition().duration(100).call(zoomBehavior.translateBy, 0, 60)
        } else if (event.key === 'ArrowDown') {
          event.preventDefault()
          svg.transition().duration(100).call(zoomBehavior.translateBy, 0, -60)
        }
      })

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

      // Excluir Antártida (id=10) y aplicar filtro de territorios de ultramar
      const featuresFiltradas = geo.features
        .filter(f => parseInt(f.id) !== 10)
        .map(filtrarUltramar)

      const worldFC = { type: 'FeatureCollection', features: featuresFiltradas }
      const projection = geoNaturalEarth1().fitSize([W, H], worldFC)
      projRef.current = projection
      const pathGen = geoPath().projection(projection)

      let g = svg.select('g.mapa-g')
      const esNuevo = g.empty()

      if (esNuevo) {
        g = svg.append('g').attr('class', 'mapa-g')
        gRef.current = g.node()

        g.selectAll('.mapa-pais')
          .data(featuresFiltradas, d => d.id)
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
              nombre, visitado: count > 0, count, minAnio, soloSinAnio,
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
      } else {
        // Actualizar paths si cambió la proyección
        g.selectAll('.mapa-pais').attr('d', pathGen)
      }

      // Actualizar clases de color
      const curLpp = lppRef.current
      g.selectAll('.mapa-pais')
        .attr('class', d => {
          const info = PAISES_POR_NUM[+d.id]
          return `mapa-pais ${clasePais(info?.alpha2, curLpp, anioSeleccionado)}`
        })

      // Puntos de ciudades: en modo ciudades muestra todos, en modo países solo los del país enfocado
      const ciudades = lugares.filter(l => (l.tipo ?? 'ciudad') === 'ciudad')
      let dotData
      if (modo === 'ciudades') {
        dotData = ciudades.filter(l =>
          l.lat != null && l.lng != null &&
          (l.anio == null || l.anio <= anioSeleccionado)
        )
      } else {
        // modo paises: mostrar dots del país enfocado
        dotData = paisFocused
          ? ciudades.filter(l => l.pais_codigo === paisFocused && l.lat != null && l.lng != null)
          : []
      }

      const dots = g.selectAll('.mapa-ciudad').data(dotData, d => d.id)

      dots.enter()
        .append('circle')
        .attr('class', 'mapa-ciudad')
        .attr('r', 4)
        .on('mouseenter', function(event, d) {
          setTooltip({
            x: event.clientX, y: event.clientY,
            nombre: d.nombre,
            subtitulo: d.anio ? `${d.pais_nombre} · ${d.anio}` : `${d.pais_nombre} · Sin fecha`,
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
  }, [lugares, anioSeleccionado, onPaisClick, modo, paisFocused])

  const zoomIn = () => {
    if (!zoomRef.current || !svgRef.current) return
    select(svgRef.current).transition().duration(175).call(zoomRef.current.scaleBy, 1.4)
  }
  const zoomOut = () => {
    if (!zoomRef.current || !svgRef.current) return
    select(svgRef.current).transition().duration(175).call(zoomRef.current.scaleBy, 1 / 1.4)
  }
  const resetZoom = () => {
    if (!zoomRef.current || !svgRef.current) return
    select(svgRef.current).transition().duration(300).call(zoomRef.current.transform, zoomIdentity)
  }

  // Enfocar un país por alpha2: zoom al centroide del bounding box
  const enfocarPais = (alpha2) => {
    if (!zoomRef.current || !svgRef.current || !projRef.current) return
    const svg = select(svgRef.current)
    // Buscar el feature por alpha2
    const info = Object.values(PAISES_POR_NUM).find(p => p.alpha2 === alpha2)
    if (!info) return
    const proj = projRef.current
    const coords = proj([0, 0]) // placeholder; centra solo con translate
    // Simple: zoom x3 centrado en la proyección del centro del país
    // Usar el translate extent para mantenerlo dentro
    svg.transition().duration(500).call(
      zoomRef.current.transform,
      zoomIdentity.scale(3).translate(-coords[0] + W / 6, -coords[1] + H / 6)
    )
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
        tabIndex={0}
        style={{ outline: 'none' }}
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
                ? ' · Sin fecha'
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

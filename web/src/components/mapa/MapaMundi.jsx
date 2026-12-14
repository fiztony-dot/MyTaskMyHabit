import { useEffect, useRef, useState } from 'react'
import { geoNaturalEarth1, geoPath } from 'd3-geo'
import { zoom, zoomIdentity } from 'd3-zoom'
import { select } from 'd3-selection'
import { feature } from 'topojson-client'
import { PAISES_POR_NUM } from '../../data/paises'
import { getWorldTopo } from '../../lib/worldTopo'

const W = 960
const H = 540
const CLUSTER_PX = 20   // threshold en unidades SVG post-transform para agrupar puntos
const LABEL_MIN_K = 3   // mostrar etiquetas a partir de este nivel de zoom

const OVERSEAS_SKIP = {
  250: ([lon, lat]) => lat < 20 && lon < -20, // Francia: excluir Guyana, Martinica…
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

export function coordsValidas(lat, lng) {
  if (lat == null || lng == null) return false
  const la = +lat, lo = +lng
  return isFinite(la) && isFinite(lo) && la >= -90 && la <= 90 && lo >= -180 && lo <= 180
}

// Agrupa puntos cercanos usando un algoritmo voraz en coordenadas SVG post-transformación
function computeClusters(dotData, transform, proj) {
  const pts = []
  for (const d of dotData) {
    const raw = proj([+d.lng, +d.lat])
    if (!raw) continue
    const [sx, sy] = transform.apply(raw)
    pts.push({ d, sx, sy, raw })
  }

  const used = new Array(pts.length).fill(false)
  const clusters = []

  for (let i = 0; i < pts.length; i++) {
    if (used[i]) continue
    const cluster = { items: [{ d: pts[i].d, raw: pts[i].raw }], cx: pts[i].sx, cy: pts[i].sy }
    used[i] = true
    for (let j = i + 1; j < pts.length; j++) {
      if (used[j]) continue
      const dx = pts[j].sx - cluster.cx
      const dy = pts[j].sy - cluster.cy
      if (Math.sqrt(dx * dx + dy * dy) < CLUSTER_PX) {
        cluster.items.push({ d: pts[j].d, raw: pts[j].raw })
        const n = cluster.items.length
        cluster.cx = (cluster.cx * (n - 1) + pts[j].sx) / n
        cluster.cy = (cluster.cy * (n - 1) + pts[j].sy) / n
        used[j] = true
      }
    }
    clusters.push(cluster)
  }

  return clusters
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
  const svgRef        = useRef(null)
  const gRef          = useRef(null)         // <g> de países — recibe el transform del zoom
  const dotsLayerRef  = useRef(null)         // <g> de dots — fuera del zoom, posición manual
  const zoomRef       = useRef(null)
  const lppRef        = useRef({ lppConAnio: {}, paisesSinAnioSolo: new Set() })
  const projRef       = useRef(null)
  const transformRef  = useRef(zoomIdentity) // transform actual del zoom
  const dotDataRef    = useRef([])           // dotData actual para renderizar
  const [tooltip, setTooltip] = useState(null)
  const [cargando, setCargando] = useState(true)

  // Recalcular lookups en cada render (antes de los efectos)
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
  const paisesSinAnioSolo = new Set([...todosLosAlpha2SinAnio].filter(a2 => !lppConAnio[a2]))
  lppRef.current = { lppConAnio, paisesSinAnioSolo }

  // renderDots: re-dibuja la capa de dots con la transformación actual.
  // Accede solo a refs → puede llamarse desde el handler de zoom sin closure stale.
  const renderDots = () => {
    if (!dotsLayerRef.current || !projRef.current) return
    const transform = transformRef.current
    const proj      = projRef.current
    const dotData   = dotDataRef.current
    const dotsG     = select(dotsLayerRef.current)

    dotsG.selectAll('*').remove()
    if (!dotData.length) return

    const clusters = computeClusters(dotData, transform, proj)

    for (const cluster of clusters) {
      if (cluster.items.length === 1) {
        const d = cluster.items[0].d
        dotsG.append('circle')
          .attr('class', 'mapa-ciudad')
          .attr('cx', cluster.cx)
          .attr('cy', cluster.cy)
          .attr('r', 5)
          .datum(d)
          .on('mouseenter', function(event) {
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

        // Etiqueta solo a partir de LABEL_MIN_K
        if (transform.k >= LABEL_MIN_K) {
          dotsG.append('text')
            .attr('class', 'mapa-label')
            .attr('x', cluster.cx)
            .attr('y', cluster.cy - 7)
            .text(d.nombre)
        }
      } else {
        // Cluster: círculo con contador
        const r = Math.min(9 + Math.floor(cluster.items.length / 3), 13)
        const cg = dotsG.append('g')
          .attr('class', 'mapa-cluster')
          .attr('transform', `translate(${cluster.cx},${cluster.cy})`)
          .style('cursor', 'pointer')
          .on('click', () => {
            if (!zoomRef.current || !svgRef.current) return
            const rawPts = cluster.items.map(i => proj([+i.d.lng, +i.d.lat]))
            const xs = rawPts.map(p => p[0])
            const ys = rawPts.map(p => p[1])
            const pad = 60
            const dxR = Math.max(...xs) - Math.min(...xs) + 2 * pad
            const dyR = Math.max(...ys) - Math.min(...ys) + 2 * pad
            const k   = Math.min(16, 0.9 * Math.min(W / dxR, H / dyR))
            const mx  = (Math.min(...xs) + Math.max(...xs)) / 2
            const my  = (Math.min(...ys) + Math.max(...ys)) / 2
            select(svgRef.current).transition().duration(500)
              .call(zoomRef.current.transform, zoomIdentity.translate(W / 2 - mx * k, H / 2 - my * k).scale(k))
          })
          .on('mouseenter', function(event) {
            const names = cluster.items.slice(0, 5).map(i => i.d.nombre).join(', ')
            setTooltip({
              x: event.clientX, y: event.clientY,
              nombre: `${cluster.items.length} ciudades`,
              subtitulo: names + (cluster.items.length > 5 ? '…' : ''),
              esCiudad: true,
            })
          })
          .on('mousemove', function(event) {
            setTooltip(t => t ? { ...t, x: event.clientX, y: event.clientY } : null)
          })
          .on('mouseleave', () => setTooltip(null))

        cg.append('circle').attr('r', r).attr('class', 'mapa-cluster-bg')
        cg.append('text').attr('class', 'mapa-cluster-text').attr('dy', '0.35em').text(cluster.items.length)
      }
    }

    // Suprimir etiquetas solapadas (voraz, por orden de aparición)
    if (transform.k >= LABEL_MIN_K) {
      const occupied = []
      dotsG.selectAll('.mapa-label').each(function() {
        const x  = +this.getAttribute('x')
        const y  = +this.getAttribute('y')
        const hw = this.textContent.length * 3.5
        const box = { x1: x - hw, x2: x + hw, y1: y - 10, y2: y + 2 }
        const overlaps = occupied.some(b => box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1)
        if (overlaps) select(this).style('display', 'none')
        else occupied.push(box)
      })
    }
  }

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
        transformRef.current = event.transform
        renderDots()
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
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Dibujar/actualizar mapa ─────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false

    getWorldTopo().then(topo => {
      if (cancelled || !svgRef.current) return
      const svg = select(svgRef.current)
      const geo = feature(topo, topo.objects.countries)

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

        // Capa de dots FUERA del grupo de zoom → encima de los países
        const dotsLayer = svg.append('g').attr('class', 'mapa-dots-layer')
        dotsLayerRef.current = dotsLayer.node()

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
            const cur   = lppRef.current
            const count = lugares.filter(l => l.pais_codigo === alpha2).length
            const anios = cur.lppConAnio[alpha2] || []
            const minAnio = anios.length > 0 ? Math.min(...anios) : null
            const soloSinAnio = cur.paisesSinAnioSolo.has(alpha2)
            setTooltip({ x: event.clientX, y: event.clientY, nombre, visitado: count > 0, count, minAnio, soloSinAnio })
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
        // Garantizar ref a la capa de dots si ya existe
        const existing = svg.select('g.mapa-dots-layer')
        if (!existing.empty()) dotsLayerRef.current = existing.node()
        g.selectAll('.mapa-pais').attr('d', pathGen)
      }

      // Actualizar clases de color
      const curLpp = lppRef.current
      g.selectAll('.mapa-pais').attr('class', d => {
        const info = PAISES_POR_NUM[+d.id]
        return `mapa-pais ${clasePais(info?.alpha2, curLpp, anioSeleccionado)}`
      })

      // Calcular dotData según modo
      const ciudades = lugares.filter(l =>
        (l.tipo ?? 'ciudad') === 'ciudad' && coordsValidas(l.lat, l.lng)
      )
      let dotData
      if (modo === 'ciudades') {
        dotData = ciudades.filter(l => l.anio == null || l.anio <= anioSeleccionado)
      } else {
        dotData = paisFocused
          ? ciudades.filter(l => l.pais_codigo === paisFocused)
          : []
      }
      dotDataRef.current = dotData
      renderDots()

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

      {/* Controles de zoom: esquina superior izquierda del mapa */}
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

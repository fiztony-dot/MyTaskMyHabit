import { useEffect, useState } from 'react'
import { geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import { PAISES_POR_NUM } from '../../data/paises'
import { getWorldTopo } from '../../lib/worldTopo'
import { visitados } from '../../lib/viajes/recuento'
import { ALTO, ANCHO, RECUADRO, proyecciones } from '../../lib/viajes/miniMapa'

/** Europa en grande y el mundo en una esquina: solo para mirar. */
export default function MiniMapa({ lugares }) {
  const [trazos, setTrazos] = useState(null)

  useEffect(() => {
    let vigente = true
    getWorldTopo().then((topo) => {
      if (!vigente) return
      // Sin la Antártida (010), como en el módulo
      const paises = feature(topo, topo.objects.countries).features.filter((f) => parseInt(f.id) !== 10)
      const p = proyecciones({ type: 'FeatureCollection', features: paises })
      const trazar = (proyeccion) => {
        const camino = geoPath(proyeccion)
        return paises.map((f) => ({ alpha2: PAISES_POR_NUM[+f.id]?.alpha2, d: camino(f) }))
      }
      setTrazos({ europa: trazar(p.europa), mundo: trazar(p.mundo) })
    }).catch(() => {})
    return () => { vigente = false }
  }, [])

  const hechos = new Set(visitados(lugares).map((l) => l.pais_codigo))
  const pintar = (lista) => lista.map((t, i) => (
    <path key={i} d={t.d ?? undefined} className={`mapa-pais mapa-pais--${hechos.has(t.alpha2) ? 'visitado' : 'pendiente'}`} />
  ))

  return (
    <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {trazos && (
        <>
          <g>{pintar(trazos.europa)}</g>
          <rect className="in-mundo" x={RECUADRO.x} y={RECUADRO.y} width={RECUADRO.ancho} height={RECUADRO.alto} rx="10" />
          <g>{pintar(trazos.mundo)}</g>
        </>
      )}
    </svg>
  )
}

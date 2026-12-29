import { useEffect, useState } from 'react'
import { geoNaturalEarth1, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import { PAISES_POR_NUM } from '../../data/paises'
import { getWorldTopo } from '../../lib/worldTopo'
import { visitados } from '../../lib/viajes/recuento'

const W = 960
const H = 500

/** El mapa de MyTravels en pequeño: solo para mirar. Los mismos colores (antes / este año). */
export default function MiniMapa({ lugares }) {
  const [trazos, setTrazos] = useState(null)

  useEffect(() => {
    let vigente = true
    getWorldTopo().then((topo) => {
      if (!vigente) return
      // Sin la Antártida (010), como en el módulo
      const paises = feature(topo, topo.objects.countries).features.filter((f) => parseInt(f.id) !== 10)
      const trazar = geoPath(geoNaturalEarth1().fitSize([W, H], { type: 'FeatureCollection', features: paises }))
      setTrazos(paises.map((f) => ({ alpha2: PAISES_POR_NUM[+f.id]?.alpha2, d: trazar(f) })))
    }).catch(() => {})
    return () => { vigente = false }
  }, [])

  const anio = new Date().getFullYear()
  const primera = {}
  for (const l of visitados(lugares)) primera[l.pais_codigo] = Math.min(primera[l.pais_codigo] ?? anio, l.anio ?? 0)
  const clase = (a2) => (primera[a2] === undefined ? 'pendiente' : primera[a2] === 0 ? 'sin-anio' : primera[a2] < anio ? 'antes' : 'actual')

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {trazos?.map((t, i) => <path key={i} d={t.d} className={`mapa-pais mapa-pais--${clase(t.alpha2)}`} />)}
    </svg>
  )
}

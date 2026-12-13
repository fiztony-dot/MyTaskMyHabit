import { feature } from 'topojson-client'
import { geoCentroid } from 'd3-geo'
import { PAISES_POR_A2 } from '../data/paises'
import { getWorldTopo } from './worldTopo'

// Coordenadas de microestados no presentes en el TopoJSON 110m
const MICROESTADOS_COORDS = {
  AD: { lat: 42.546, lng: 1.601 },
  MC: { lat: 43.750, lng: 7.406 },
  SM: { lat: 43.942, lng: 12.458 },
  VA: { lat: 41.902, lng: 12.453 },
  LI: { lat: 47.166, lng: 9.555 },
  MT: { lat: 35.937, lng: 14.375 },
  MV: { lat:  3.202, lng: 73.220 },
  SG: { lat:  1.353, lng: 103.820 },
  BH: { lat: 26.000, lng: 50.550 },
  BN: { lat:  4.943, lng: 114.943 },
  MU: { lat: -20.287, lng: 57.550 },
  BB: { lat: 13.193, lng: -59.543 },
  LC: { lat: 13.909, lng: -60.978 },
  VC: { lat: 12.984, lng: -61.287 },
  GD: { lat: 12.117, lng: -61.679 },
  AG: { lat: 17.060, lng: -61.796 },
  KN: { lat: 17.357, lng: -62.782 },
  DM: { lat: 15.415, lng: -61.371 },
}

export async function getCentroPais(alpha2) {
  const pais = PAISES_POR_A2[alpha2]
  if (!pais) return null
  const numId = pais.num
  if (!numId) return MICROESTADOS_COORDS[alpha2] || null
  try {
    const topo = await getWorldTopo()
    const geo = feature(topo, topo.objects.countries)
    const f = geo.features.find(ft => parseInt(ft.id) === numId)
    if (!f) return MICROESTADOS_COORDS[alpha2] || null
    const [lon, lat] = geoCentroid(f)
    return { lat, lng: lon }
  } catch {
    return MICROESTADOS_COORDS[alpha2] || null
  }
}

import { feature, merge } from 'topojson-client'
import { geoCentroid } from 'd3-geo'
import { PAISES_POR_NUM, PAISES_POR_A2 } from '../../data/paises'

// Cajas [lonMin, lonMax, latMin, latMax]; dos cajas cuando el continente cruza el antimeridiano.
// Europa llega hasta Siberia porque paises.js asigna toda Rusia a EU.
const REGIONES = {
  EU: [[-32, 180, 34, 82], [-180, -168, 60, 72]],
  AS: [[25, 150, -12, 80]],
  AF: [[-26, 60, -36, 38]],
  // Por debajo de 40° se corta en -140 para dejar fuera Hawái
  NA: [[-180, -12, 40, 85], [-140, -12, 5, 40]],
  SA: [[-93, -30, -57, 14]],
  OC: [[110, 180, -50, 25], [-180, -120, -50, 25]],
}

// Territorios del atlas sin entrada en paises.js (por id ISO, o por nombre si no tienen id)
const SIN_ENTRADA = {
  '304': 'NA', // Groenlandia
  '630': 'NA', // Puerto Rico
  '238': 'SA', // Malvinas
  '540': 'OC', // Nueva Caledonia
  'Kosovo': 'EU',
  'N. Cyprus': 'EU',
  'Somaliland': 'AF',
}

export function continenteDe(geo) {
  const alpha2 = PAISES_POR_NUM[+geo.id]?.alpha2
  if (alpha2) return PAISES_POR_A2[alpha2]?.cont ?? null
  return SIN_ENTRADA[geo.id ?? geo.properties?.name] ?? null
}

function enRegion([lon, lat], cont) {
  return REGIONES[cont].some(([x1, x2, y1, y2]) => lon >= x1 && lon <= x2 && lat >= y1 && lat <= y2)
}

/** Contorno exterior (MultiPolygon) del continente, sin los polígonos de ultramar. */
export function contornoContinente(topo, cont) {
  if (!REGIONES[cont]) return null
  const poligonos = []
  for (const geo of topo.objects.countries.geometries) {
    if (continenteDe(geo) !== cont) continue
    const partes = geo.type === 'MultiPolygon' ? geo.arcs : geo.type === 'Polygon' ? [geo.arcs] : []
    for (const arcs of partes) {
      const poligono = { type: 'Polygon', arcs }
      if (enRegion(geoCentroid(feature(topo, poligono)), cont)) poligonos.push(poligono)
    }
  }
  return merge(topo, poligonos)
}

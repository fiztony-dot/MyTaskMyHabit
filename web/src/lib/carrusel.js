// La lógica del carrusel de Inicio, sin pantalla
export const CADA_MS = 8000
export const CUANTAS = 12

/** [n] fotos al azar, sin vídeos ni repetidas. */
export function elegir(fotos, n = CUANTAS, azar = Math.random) {
  const pool = [...new Map(fotos.filter((f) => f.resourceType !== 'video').map((f) => [`${f.coleccion}/${f.id}`, f])).values()]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, n)
}

export const claveDe = (f) => `${f.coleccion}/${f.id}`

/** La foto que está [delta] puestos más allá de [clave], saltando las que han fallado; null si no queda ninguna. */
export function paso(fotos, rotas, clave, delta) {
  const n = fotos.length
  let i = fotos.findIndex((f) => claveDe(f) === clave)
  if (i < 0) i = delta > 0 ? -1 : 0
  for (let k = 0; k < n; k++) {
    i = (i + delta + n) % n
    if (!rotas.has(claveDe(fotos[i]))) return claveDe(fotos[i])
  }
  return null
}

/** Cambia sola salvo que algo la detenga. */
export const avanza = ({ pausada, encima, oculta, reducido }) => !(pausada || encima || oculta || reducido)

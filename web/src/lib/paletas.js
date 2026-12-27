// Las paletas del modo claro. Sus colores están en styles/tokens-rediseno.css, bajo [data-paleta="id"]
export const PALETAS = [
  { id: 'papel', nombre: 'Papel' },
  { id: 'salvia', nombre: 'Salvia' },
  { id: 'lavanda', nombre: 'Lavanda' },
  { id: 'melocoton', nombre: 'Melocotón' },
  { id: 'cielo', nombre: 'Cielo' },
]
export const CLAVE_PALETA = 'mtmh_paleta'
export const CLAVE_MODO = 'mtmh_theme'

/** Lo guardado, o Papel y claro si no hay nada, no vale o el almacenamiento falla. */
export function leerTema(almacen) {
  try {
    const paleta = almacen.getItem(CLAVE_PALETA)
    return {
      paleta: PALETAS.some((p) => p.id === paleta) ? paleta : PALETAS[0].id,
      oscuro: almacen.getItem(CLAVE_MODO) === 'dark',
    }
  } catch {
    return { paleta: PALETAS[0].id, oscuro: false }
  }
}

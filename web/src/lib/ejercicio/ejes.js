// Escalas y etiquetas de las gráficas de Ejercicio. Puras.

const PASOS = [1, 2, 5, 10, 20, 50, 100]

/**
 * Eje ajustado a los datos, con margen y marcas redondas: no empieza en cero, así que solo sirve para
 * líneas. Los huecos (null) no cuentan. null si no hay ningún dato.
 */
export function escalaAjustada(valores) {
  const con = valores.filter((v) => v != null)
  if (con.length === 0) return null
  const bajo = Math.min(...con)
  const alto = Math.max(...con)
  const margen = Math.max(2, (alto - bajo) * 0.15)
  const paso = PASOS.find((p) => (alto - bajo + 2 * margen) / p <= 4) ?? PASOS.at(-1)
  const min = Math.max(0, Math.floor((bajo - margen) / paso) * paso)
  const max = Math.ceil((alto + margen) / paso) * paso
  return { min, max, marcas: Array.from({ length: Math.round((max - min) / paso) + 1 }, (_, i) => min + i * paso) }
}

/** Los índices seguidos con dato: cada grupo es un trozo de línea y entre grupos queda un hueco. */
export function trozosLinea(valores) {
  const trozos = []
  valores.forEach((v, i) => {
    if (v == null) return
    if (i === 0 || valores[i - 1] == null) trozos.push([])
    trozos.at(-1).push(i)
  })
  return trozos
}

/**
 * Qué barras de [n], separadas [paso] px, llevan fecha, de la última hacia atrás. Ninguna se sale del
 * dibujo ni queda cortada por la izquierda de lo que se ve al abrir ([desdeVisible]), ni pisa a otra.
 * Devuelve Map índice → { x, textAnchor }.
 */
export function etiquetasEje(n, paso, desdeVisible = 0, ancho = 44) {
  const total = n * paso
  const puestas = new Map()
  let libre = total
  for (let i = n - 1; i >= 0; i--) {
    const centro = i * paso + paso / 2
    const x0 = Math.min(Math.max(centro - ancho / 2, 0), Math.max(total - ancho, 0))
    if (x0 < desdeVisible || x0 + ancho > libre) continue
    puestas.set(i, x0 === 0 ? { x: 0, textAnchor: 'start' }
      : x0 === total - ancho ? { x: total, textAnchor: 'end' } : { x: centro, textAnchor: 'middle' })
    libre = x0 - 4
  }
  return puestas
}

/** El tope de un eje de barras, redondeado hacia arriba para que la mitad sea legible: 1175 → 1500. */
export function topeBarras(n) {
  if (n <= 10) return n
  const paso = 10 ** Math.floor(Math.log10(n)) / 2
  return Math.ceil(n / paso) * paso
}

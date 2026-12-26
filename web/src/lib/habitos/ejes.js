// Posiciones y textos de los ejes de las gráficas y de los mapas de calor. Puras.
import { diaSemana, diasEntre, formatear, lunes } from './fechas.js'

const mesCorto = (f) => formatear(f, { month: 'short' }).replace('.', '')
const anio = (f) => f.slice(2, 4)

/**
 * El rango partido en un bloque por mes, cada uno con sus columnas de semanas (filas de lunes a
 * domingo). [inicio] es la primera columna del bloque contando todas las anteriores.
 */
export function bloquesMeses(fechas) {
  const bloques = []
  for (const fecha of fechas) {
    const mes = fecha.slice(0, 7)
    let b = bloques.at(-1)
    if (!b || b.mes !== mes) {
      const texto = bloques.length === 0 || mes.endsWith('-01') ? `${mesCorto(fecha)} ${anio(fecha)}` : mesCorto(fecha)
      b = { mes, texto, lunes: lunes(fecha), inicio: b ? b.inicio + b.columnas : 0, columnas: 0, celdas: [] }
      bloques.push(b)
    }
    const col = Math.floor(diasEntre(b.lunes, fecha) / 7)
    b.columnas = Math.max(b.columnas, col + 1)
    b.celdas.push({ fecha, col, fila: diaSemana(fecha) - 1 })
  }
  return bloques
}

/**
 * Una etiqueta por barra mensual según el ancho [paso]: «ene 26» si cabe; si no, el mes (o su
 * inicial) y el año debajo. El año solo aparece en la primera barra y cuando cambia.
 */
export function etiquetasMensuales(meses, paso) {
  return meses.map((f, i) => {
    const cambia = i === 0 || f.slice(0, 4) !== meses[i - 1].slice(0, 4)
    if (paso >= 36) return { arriba: cambia ? `${mesCorto(f)} ${anio(f)}` : mesCorto(f), abajo: '' }
    return { arriba: paso >= 23 ? mesCorto(f) : mesCorto(f)[0].toUpperCase(), abajo: cambia ? anio(f) : '' }
  })
}

/**
 * Etiquetas de una serie diaria: el número de cada día y, debajo, el mes y el año donde empieza un
 * mes. También en la primera y en la última (lo que se ve al abrir) si el cambio de mes más cercano
 * queda lo bastante lejos para no pisarse.
 */
export function etiquetasDiarias(dias) {
  const cambios = dias.map((f, i) => i > 0 && f.slice(0, 7) !== dias[i - 1].slice(0, 7))
  const primero = cambios.indexOf(true)
  const ultimo = cambios.lastIndexOf(true)
  const conMes = (i) => {
    if (cambios[i]) return true
    if (i === 0) return primero === -1 || primero >= 3
    return i === dias.length - 1 && (ultimo === -1 ? i >= 3 : i - ultimo >= 3)
  }
  return dias.map((f, i) => ({ arriba: String(+f.slice(8)), abajo: conMes(i) ? `${mesCorto(f)} ${anio(f)}` : '' }))
}

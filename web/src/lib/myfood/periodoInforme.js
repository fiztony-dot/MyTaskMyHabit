// El periodo de un informe: qué fechas son, cómo se dicen y qué hay anotado. El servidor vuelve a comprobarlo todo.
import * as C from './calc.js'

export const PERIODOS_INFORME = [['semana', 'Semana'], ['mes', 'Mes'], ['trimestre', '3 meses'], ['anio', 'Año'], ['libre', 'Personalizado']]

const fmt = (t, o) => C.fecha(t).toLocaleDateString('es-ES', { timeZone: 'UTC', ...o })
const mes = (t) => fmt(t, { month: 'long' })
const larga = (t) => fmt(t, { day: 'numeric', month: 'long' })

export const inicial = (hoy) => ({ periodo: 'mes', ancla: hoy, desde: C.rango('mes', hoy)[0], hasta: hoy })

export const fechasDe = (e) => (e.periodo === 'libre' ? [e.desde, e.hasta] : C.rango(e.periodo, e.ancla))

/** Por qué no valen las fechas personalizadas, o null. */
export function problemaFechas(e, hoy) {
  if (e.periodo !== 'libre') return null
  if (!e.desde || !e.hasta) return 'Elige las dos fechas.'
  if (e.desde > e.hasta) return '«Desde» no puede ser posterior a «Hasta».'
  if (e.hasta > hoy) return 'No se pueden elegir fechas futuras.'
  if (e.hasta >= C.mover('anio', e.desde, 1)) return 'Como mucho, un año.'
  return null
}

/** «Del 1 al 31 de diciembre»; el año solo si no es el actual o si cambia. */
export function textoFechas(desde, hasta, hoy) {
  const anio = (t) => (t.slice(0, 4) === hoy.slice(0, 4) ? '' : ` de ${t.slice(0, 4)}`)
  if (desde === hasta) return `El ${larga(desde)}${anio(desde)}`
  if (desde.slice(0, 7) === hasta.slice(0, 7)) return `Del ${+desde.slice(8)} al ${larga(hasta)}${anio(hasta)}`
  if (desde.slice(0, 4) === hasta.slice(0, 4)) return `Del ${larga(desde)} al ${larga(hasta)}${anio(hasta)}`
  return `Del ${larga(desde)} de ${desde.slice(0, 4)} al ${larga(hasta)} de ${hasta.slice(0, 4)}`
}

export function textoBoton(e, hoy) {
  const [a, b] = fechasDe(e)
  const otro = a.slice(0, 4) === hoy.slice(0, 4) ? '' : ` de ${a.slice(0, 4)}`
  if (e.periodo === 'mes') return `Analizar ${mes(a)}${otro}`
  if (e.periodo === 'anio') return `Analizar ${a.slice(0, 4)}`
  if (e.periodo === 'trimestre' && a.slice(0, 4) === b.slice(0, 4)) return `Analizar de ${mes(a)} a ${mes(b)}${otro}`
  const t = textoFechas(a, b, hoy)
  return `Analizar ${t[0].toLowerCase()}${t.slice(1)}`
}

/** Lo anotado: días terminados y, aparte, si hay algo hoy. */
export function anotado(datos, desde, hasta, hoy) {
  const dias = new Set()
  let deHoy = false
  for (const a of datos.apuntes) {
    if (a.fecha < desde || a.fecha > hasta) continue
    if (a.fecha < hoy) dias.add(a.fecha)
    else if (a.fecha === hoy) deHoy = true
  }
  const n = dias.size
  const texto = !n ? (deHoy ? 'Solo hoy, en curso' : 'Nada anotado')
    : `${n === 1 ? '1 día anotado' : `${n} días anotados`}${deHoy ? ' y hoy en curso' : ''}`
  return { dias: n, hoy: deHoy, hay: n > 0 || deHoy, texto }
}

export const peticionDe = (e) => (e.periodo === 'libre' ? { periodo: 'libre', desde: e.desde, hasta: e.hasta } : { periodo: e.periodo, ancla: e.ancla })

// Día, semana (lunes a domingo), mes y año, desplazados desde hoy. El año es siempre el actual.

import { diasEntre, finMes, inicioMes, lunes, sumarDias, sumarMeses } from '../habitos/fechas.js'
import { diaCorto, diaLargo, MESES, mayuscula } from './formato.js'

export const PERIODOS = [['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes'], ['anio', 'Año']]

const diasDe = (desde, hasta) => Array.from({ length: diasEntre(desde, hasta) + 1 }, (_, i) => sumarDias(desde, i))

export function periodo(tipo, desplazamiento, hoy) {
  const off = tipo === 'anio' ? 0 : Math.min(0, desplazamiento)
  let desde, hasta, etiqueta
  if (tipo === 'dia') {
    desde = hasta = sumarDias(hoy, off)
    etiqueta = mayuscula(diaLargo(desde))
  } else if (tipo === 'semana') {
    desde = sumarDias(lunes(hoy), 7 * off)
    hasta = sumarDias(desde, 6)
    etiqueta = `${diaCorto(desde)} – ${diaCorto(hasta)}`
  } else if (tipo === 'mes') {
    desde = sumarMeses(inicioMes(hoy), off)
    hasta = finMes(desde)
    etiqueta = `${MESES[Number(desde.slice(5, 7)) - 1]} ${desde.slice(0, 4)}`
  } else {
    desde = `${hoy.slice(0, 4)}-01-01`
    hasta = `${hoy.slice(0, 4)}-12-31`
    etiqueta = hoy.slice(0, 4)
  }
  return { tipo, off, desde, hasta, etiqueta, dias: tipo === 'anio' ? [] : diasDe(desde, hasta) }
}

/** No se va antes del primer día con datos ni después de hoy. */
export const limites = (p, primera) => ({
  anterior: p.tipo !== 'anio' && primera != null && p.desde > primera,
  siguiente: p.tipo !== 'anio' && p.off < 0,
})

/** El desplazamiento del periodo de [tipo] que contiene [fecha]. */
export function desplazamientoDe(tipo, fecha, hoy) {
  if (tipo === 'dia') return diasEntre(hoy, fecha)
  if (tipo === 'semana') return diasEntre(lunes(hoy), lunes(fecha)) / 7
  if (tipo === 'mes') return (Number(fecha.slice(0, 4)) - Number(hoy.slice(0, 4))) * 12 + Number(fecha.slice(5, 7)) - Number(hoy.slice(5, 7))
  return 0
}

// ── Estado en la dirección: sin datos de salud, solo qué pantalla es ───────────

const METRICAS = ['ritmo', 'swolf', 'cpl', 'mpc', 'cad']

export function leerEstado(params) {
  const de = (clave, validos, inicial) => (validos.includes(params.get(clave)) ? params.get(clave) : inicial)
  const entero = (clave, min, max) => {
    const n = Number(params.get(clave) ?? 0)
    return Number.isInteger(n) && n >= min && n <= max ? n : 0
  }
  const deporte = /^(nat|fue|pad|sen|spi|lib|x\d{1,2})$/.test(params.get('deporte') ?? '') ? params.get('deporte') : null
  return {
    vista: deporte && params.get('vista') === 'deporte' ? 'deporte' : 'resumen',
    periodo: de('periodo', PERIODOS.map(([c]) => c), 'mes'),
    deporte,
    desplazamiento: entero('desplazamiento', -20000, 0),
    // Cuál de las sesiones del día (0 la primera)
    sesion: entero('sesion', 0, 50),
    metrica: de('metrica', METRICAS, 'ritmo'),
    ejemplo: params.get('ejemplo') === '1',
  }
}

export function escribirEstado(estado) {
  const q = new URLSearchParams()
  if (estado.vista === 'deporte') { q.set('vista', 'deporte'); q.set('deporte', estado.deporte) }
  if (estado.periodo !== 'mes') q.set('periodo', estado.periodo)
  if (estado.desplazamiento) q.set('desplazamiento', String(estado.desplazamiento))
  if (estado.vista === 'deporte' && estado.sesion) q.set('sesion', String(estado.sesion))
  if (estado.vista === 'deporte' && estado.metrica !== 'ritmo') q.set('metrica', estado.metrica)
  if (estado.ejemplo) q.set('ejemplo', '1')
  return q
}

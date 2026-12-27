// Qué se ve en el panel según el rango y la pantalla de una sesión
// (docs/EJERCICIO_HEALTH_CONNECT.md, sección 15). Funciones puras.

import { RANGOS } from '../habitos/enlaces.js'
import { cambio, enRango, esNatacion, nombreActividad, ordenarSesiones, periodos, ritmoMedio, ritmoPor100, totales } from './calculo.js'
import { diaCorto, diaLargo, distancia, duracion, nombrePeriodo, pulso, reloj } from './formato.js'

// ── Rango y agrupación ──────────────────────────────────────────────────────

/** El de Ejercicio; Hábitos sigue con el suyo. */
export const RANGO_INICIAL = '90d'

export const leerRango = (params) => {
  const rango = params.get('rango')
  return RANGOS.some(([clave]) => clave === rango) ? rango : RANGO_INICIAL
}

/** «Por ejercicio»: cuanto más corto el rango, más detalle. */
export const agrupacionDetalle = (rango) => ({ '30d': 'sesion', '90d': 'semana' }[rango] ?? 'mes')

export const agrupacionResumen = (rango) => (rango === '30d' || rango === '90d' ? 'semana' : 'mes')

/** La hora local con la que se grabó, o null si no se sabe su desfase. */
export function horaLocal(s) {
  if (s.desfaseSeg == null) return null
  return new Date(Date.parse(s.inicio) + s.desfaseSeg * 1000).toISOString().slice(11, 16)
}

// ── Barras ──────────────────────────────────────────────────────────────────

/**
 * Los datos de las gráficas de una actividad, por sesión, semana o mes. [elegible]: puede ser el mejor
 * (una sesión siempre; una semana o un mes, solo cerrado y entero).
 */
export function datosEvolucion(sesiones, tipo, desde, hoy) {
  if (tipo === 'sesion') {
    return ordenarSesiones(enRango(sesiones, desde, hoy)).map((s, i) => {
      const hora = horaLocal(s)
      return {
        clave: `${s.fecha}#${i}`, corta: diaCorto(s.fecha), nombre: `${diaLargo(s.fecha)}${hora ? `, ${hora}` : ''}`,
        enCurso: false, parcial: false, elegible: true, sesion: s,
        sesiones: 1, duracionSeg: s.duracionSeg, distanciaM: s.distanciaM,
      }
    })
  }
  return periodos(sesiones, tipo, desde, hoy).map((p) => ({
    clave: p.inicio, corta: diaCorto(p.inicio), nombre: nombrePeriodo(tipo, p.inicio),
    enCurso: p.enCurso, parcial: p.parcial, elegible: p.entero, sesion: null,
    sesiones: p.sesiones, duracionSeg: p.duracionSeg, distanciaM: p.distanciaM,
  }))
}

/**
 * Las barras con el valor más alto entre las [elegible]. En un empate se marcan todas, y el valor se
 * escribe solo sobre [rotulo], la más reciente. Un 0 o un hueco nunca son el mejor.
 */
export function mejores(datos) {
  const con = datos.map((d, i) => [d, i]).filter(([d]) => d.elegible && d.valor > 0)
  const max = Math.max(0, ...con.map(([d]) => d.valor))
  const indices = con.filter(([d]) => d.valor === max).map(([, i]) => i)
  return { indices: new Set(indices), rotulo: indices.at(-1) ?? null }
}

/** Ancho de cada barra o punto. Hasta 24 caben siempre; con más, puede haber desplazamiento. */
export const pasoBarra = (visible, n) => Math.min(Math.max(visible / n, n > 24 ? 12 : 4), 48)

// ── Comparativas compactas ──────────────────────────────────────────────────

/** «▲ 25 %», «▼ 10 %», «= 2 %»; sin porcentaje si antes era 0, y «—» sin datos. */
export function flecha({ sentido, pct, ahora }) {
  if (sentido === 'sinDatos') return '—'
  const signo = sentido === 'sube' ? '▲' : sentido === 'baja' ? '▼' : '='
  if (pct == null) return ahora > 0 ? `${signo} (antes 0)` : signo
  return `${signo} ${Math.abs(pct)} %`
}

/** Sesiones, tiempo y distancia de una comparativa; la distancia, solo si la hay en algún lado. */
export function diferencias(actual, anterior) {
  return [['Sesiones', 'sesiones'], ['Tiempo', 'duracionSeg'], ['Distancia', 'distanciaM']]
    .filter(([, campo]) => actual[campo] != null && (campo !== 'distanciaM' || anterior[campo] != null))
    .map(([texto, campo]) => [texto, cambio(actual[campo], anterior[campo])])
}

// ── Pantalla de una sesión ──────────────────────────────────────────────────

export const RUTA_SESION = '/ejercicio/sesion'

/**
 * Cómo ir a una sesión: la dirección no lleva nada de ella. Cuál es, y la del panel del que se viene
 * ([busqueda]: pestaña, rango y ejemplo), van en el estado del historial. [montaje] distingue una
 * recarga, que devuelve al panel.
 */
export const destinoSesion = (s, busqueda, montaje) => ({
  ruta: RUTA_SESION,
  state: { sesion: { origen: s.origen, inicio: s.inicio }, busqueda, montaje },
})

export const buscarSesion = (sesiones, id) =>
  sesiones.find((s) => s.origen === id?.origen && s.inicio === id?.inicio) ?? null

/** La anterior y la siguiente de la misma actividad, en todo el histórico; null en los extremos. */
export function vecinas(sesiones, s) {
  const suyas = ordenarSesiones(sesiones.filter((x) => nombreActividad(x) === nombreActividad(s)))
  const i = suyas.findIndex((x) => x.origen === s.origen && x.inicio === s.inicio)
  return { anterior: suyas[i - 1] ?? null, siguiente: i < 0 ? null : suyas[i + 1] ?? null }
}

/**
 * La sesión frente a la media de las de su actividad en el rango ([lista], ya filtrada). La distancia
 * media es la de las sesiones con distancia; el ritmo, solo en natación.
 */
export function comparaConMedia(s, lista) {
  const t = totales(lista)
  const filas = [
    ['Duración', s.duracionSeg, t.mediaSeg, duracion],
    ['Distancia', s.distanciaM, t.mediaDistanciaM, distancia],
    ...(esNatacion(s) ? [['Ritmo /100 m', ritmoPor100(s.activoSeg, s.distanciaM), ritmoMedio(lista), reloj]] : []),
    ['Pulso medio', s.fcMedia, t.fcMedia, pulso],
  ]
  return filas.map(([texto, valor, media, formato]) => ({
    texto, valor, media, formato, cambio: cambio(valor, media), ritmo: formato === reloj,
  }))
}

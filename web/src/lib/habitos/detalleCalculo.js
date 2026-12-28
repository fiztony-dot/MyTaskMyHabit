// «Cómo se calcula»: los números que hay detrás de cada %. No hay fórmulas propias: salen de las
// mismas funciones de calculo.js que dan las cifras de la pantalla. Puras.
import {
  enTantoPorCiento, finHistorico, mediaDePeriodos, pesoEnGeneral, porcentajeGeneral,
} from './calculo.js'
import { diasEntre, formatear } from './fechas.js'

export const decimal = (n, cifras = 2) => n.toLocaleString('es-ES', { maximumFractionDigits: cifras })

const UNIDAD = { DIARIA: ['día', 'días'], SEMANAL: ['semana', 'semanas'], MENSUAL: ['mes', 'meses'] }

/**
 * El % ponderado de un grupo de hábitos (todos o los de una categoría).
 * pct es null cuando la pantalla no tiene cifra.
 */
export function calculoPonderado(datos, hoy) {
  const filas = []
  const fuera = []
  const sinCifra = []
  for (const d of datos) {
    if (d.pct == null) {
      sinCifra.push({ id: d.habito.id, nombre: d.habito.nombre })
      continue
    }
    const w = pesoEnGeneral(d, hoy)
    if (!w) {
      fuera.push({
        id: d.habito.id,
        nombre: d.habito.nombre,
        motivo: 'en pausa desde hace 180 días o más',
      })
      continue
    }
    const pct = enTantoPorCiento(d.pct)
    filas.push({
      id: d.habito.id, nombre: d.habito.nombre, categoriaId: d.habito.categoria_id, pct, ...w,
      dias: Math.min(d.dias, 180), dificultad: d.habito.dificultad, sinPeriodos: d.periodos.length === 0,
      producto: pct * w.peso,
    })
  }
  const pesoTotal = filas.reduce((t, f) => t + f.peso, 0)
  const suma = filas.reduce((t, f) => t + f.producto, 0)
  for (const f of filas) f.sobreTotal = pesoTotal > 0 ? f.producto / pesoTotal : 0
  filas.sort((a, b) => b.producto - a.producto || a.nombre.localeCompare(b.nombre, 'es'))
  return {
    filas, fuera, sinCifra, pesoTotal, suma,
    media: pesoTotal > 0 ? suma / pesoTotal : null,
    pct: pesoTotal > 0 ? enTantoPorCiento(porcentajeGeneral(datos, hoy)) : null,
  }
}

/** Cómo puntúa cada periodo del hábito, en frases. */
function reglas(habito, sinTope, binario) {
  const [uno] = UNIDAD[habito.frecuencia]
  const cada = uno === 'semana' ? 'Cada semana' : `Cada ${uno}`
  const lineas = []
  if (habito.tipo_objetivo === 'LIMITE_MAXIMO') {
    lineas.push(habito.tramos_limite
      ? `${cada} puntúa según lo consumido, con los tramos del hábito.`
      : `${cada} vale 100 % si lo consumido no pasa del límite y 0 % si lo pasa.`)
    if (habito.frecuencia === 'MENSUAL') lineas.push('En el mes en que empezó, el límite se reparte según los días.')
  } else {
    if (habito.frecuencia === 'MENSUAL' && habito.objetivo_porcentaje_dias != null) {
      lineas.push(`El objetivo de cada mes es el ${habito.objetivo_porcentaje_dias} % de sus días sin pausa, redondeado hacia arriba.`)
    }
    if (binario) lineas.push(`${cada} vale 100 % si llega al objetivo y 0 % si no. Lo que sobra no cuenta.`)
    else if (sinTope) lineas.push(`${cada} vale lo hecho dividido entre su objetivo, sin tope: puede valer más de 100 %.`)
    else lineas.push(`${cada} vale lo hecho dividido entre su objetivo, como mucho 100 %. Lo que sobra no pasa a otro periodo.`)
  }
  lineas.push('La cifra es la media de los periodos (todos pesan igual), redondeada y con tope 100 %.')
  lineas.push('No cuentan el periodo en curso ni los periodos enteros en pausa.')
  return lineas
}

const nombrePeriodo = (frecuencia, inicio) => {
  if (frecuencia === 'MENSUAL') return formatear(inicio, { month: 'long', year: 'numeric' })
  return frecuencia === 'SEMANAL' ? `Semana del ${formatear(inicio)}` : formatear(inicio)
}

/** El detalle de un hábito en el rango: cada periodo de los que dan su % y el peso en el general. */
export function calculoHabito(d, datos, hoy) {
  const { habito, periodos } = d
  const [uno, varios] = UNIDAD[habito.frecuencia]
  const limite = habito.tipo_objetivo === 'LIMITE_MAXIMO'
  const sinTope = !limite && habito.tipo_medicion === 'PROPORCIONAL_SIN_TOPE'
  const media = periodos.length ? mediaDePeriodos(habito, periodos) : null
  const binario = !limite && habito.tipo_medicion === 'BINARIO'
  const filas = periodos.map((p) => ({
    inicio: p.inicio, nombre: nombrePeriodo(habito.frecuencia, p.inicio), hecho: p.progreso, objetivo: p.objetivo,
    vale: p.pct, cumplido: p.cumplido,
  }))
  // Los diarios son cientos de periodos: se agrupan por mes, con los días dentro
  let grupos = null
  if (habito.frecuencia === 'DIARIA') {
    const meses = new Map()
    for (const f of filas) {
      const mes = f.inicio.slice(0, 7)
      if (!meses.has(mes)) meses.set(mes, { clave: mes, nombre: nombrePeriodo('MENSUAL', `${mes}-01`), filas: [], suma: 0, cumplidos: 0 })
      const g = meses.get(mes)
      g.filas.push(f)
      g.suma += f.vale
      if (f.cumplido) g.cumplidos += 1
    }
    grupos = [...meses.values()]
  }
  const fin = finHistorico(habito.frecuencia, hoy)
  const desdeInicio = habito.fecha_inicio > fin ? 0 : diasEntre(habito.fecha_inicio, fin) + 1
  const general = calculoPonderado(datos, hoy)
  const fila = general.filas.find((f) => f.id === habito.id)
  return {
    uno, varios, binario, limite, sinTope, filas, grupos,
    unidad: habito.unidad ?? '',
    reglas: reglas(habito, sinTope, binario),
    desde: periodos[0]?.inicio ?? null,
    hasta: periodos.at(-1)?.fin ?? null,
    n: periodos.length,
    cumplidos: periodos.filter((p) => p.cumplido).length,
    suma: media?.suma ?? 0,
    media: media ? media.suma / periodos.length * 100 : null,
    pct: d.pct == null ? null : enTantoPorCiento(d.pct),
    // Nunca ha cerrado un periodo: ampliar el rango no le daría cifra
    nuevo: habito.fecha_inicio > fin,
    peso: {
      desdeInicio,
      pausados: Math.max(desdeInicio - d.dias, 0),
      efectivos: d.dias,
      conTope: Math.min(d.dias, 180),
      dificultad: habito.dificultad,
      fila: fila ?? null,
      contribucion: fila ? fila.sobreTotal : null,
      pesoTotal: general.pesoTotal,
    },
  }
}

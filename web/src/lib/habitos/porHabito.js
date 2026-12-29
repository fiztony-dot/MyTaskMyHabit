// Cálculos de la pestaña «Por hábito» (docs/HABITOS_MIGRACION.md, sección 14). Funciones puras.
import { cumplimientoTareas, enTantoPorCiento, estadoDia, finHistorico, periodoDe, periodosCerrados } from './calculo.js'
import { comparativa, tendencia } from './estadisticas.js'
import { diasEntre, inicioMes, lunes, maxF, rango, sumarDias } from './fechas.js'
import { esPeriodico, numero } from './textos.js'

/** Los mensuales van por mes; los semanales y los diarios, por semana. */
export const periodoDeHabito = (habito) => (habito.frecuencia === 'MENSUAL' ? 'mes' : 'semana')

export const tipoDeHabito = (habito) => ({ LIMITE_MAXIMO: 'limite', CUANTITATIVO: 'cantidad' })[habito.tipo_objetivo] ?? 'veces'

const campoDe = (habito) => ({ limite: 'valor_decimal', cantidad: 'valor_progreso' })[tipoDeHabito(habito)]

/** Lo registrado entre dos días: cantidad sumada o, en sí/no y veces, veces hechas. */
export function sumaRegistrada({ habito, registros }, desde, hasta) {
  const campo = campoDe(habito)
  return rango(maxF(desde, habito.fecha_inicio), hasta).reduce((t, f) => {
    const r = registros.get(f)
    if (!r) return t
    return t + (campo ? r[campo] ?? 0 : r.completado ? 1 : 0)
  }, 0)
}

/**
 * Periodos cerrados que llegan al rango, para la evolución. En los diarios, los días del rango
 * agrupados por semanas terminadas.
 */
export function periodosDeHabito(d, desde) {
  if (d.habito.frecuencia !== 'DIARIA') return d.periodos
  const semanaEnCurso = lunes(d.hoy)
  const semanas = new Map()
  for (const p of periodosCerrados(d, desde)) {
    const inicio = lunes(p.inicio)
    if (inicio >= semanaEnCurso) continue
    const s = semanas.get(inicio) ?? { inicio, progreso: 0, objetivo: 0, suma: 0, n: 0, cumplido: true, excedido: false }
    s.progreso += p.progreso
    s.objetivo += p.objetivo
    s.suma += Math.min(p.pct, 1)
    s.n += 1
    s.cumplido = s.cumplido && p.cumplido
    s.excedido = s.excedido || p.progreso > p.objetivo + 1e-4
    semanas.set(inicio, s)
  }
  return [...semanas.values()].map((s) => ({ ...s, pct: s.suma / s.n }))
}

/**
 * Los que cuentan en las cifras por periodo: terminados y sin días con datos anteriores al rango.
 * La semana o el mes en que empieza el hábito cuenta si empezó dentro del rango.
 */
export const periodosCompletos = (d, desde) =>
  periodosDeHabito(d, desde).filter((p) => maxF(p.inicio, d.habito.fecha_inicio) >= desde)

/**
 * Aviso de extremos parciales de una gráfica por semana o por mes, o null. [claves]: el primer día
 * de cada barra, en orden.
 */
export function notaExtremos(claves, por, desde, hoy, inicioHabito) {
  if (claves.length === 0) return null
  const actual = por === 'mes' ? inicioMes(hoy) : lunes(hoy)
  const primero = claves[0] < desde && inicioHabito < desde
  const ultimo = claves.at(-1) === actual
  const [el, nombre] = por === 'mes' ? ['El', 'mes'] : ['La', 'semana']
  const [primer, ult] = por === 'mes' ? ['primer', 'último'] : ['primera', 'última']
  if (primero && ultimo) return `${el} ${primer} y ${el.toLowerCase()} ${ult} ${nombre} del rango son parciales.`
  if (primero) return `${el} ${primer} ${nombre} del rango es parcial.`
  return ultimo ? `${el} ${ult} ${nombre} del rango es parcial.` : null
}

const media = (lista) => (lista.length ? lista.reduce((t, x) => t + x, 0) / lista.length : null)

export function cifrasDeHabito(d, desde, hoy) {
  const { habito, registros } = d
  const tipo = tipoDeHabito(habito)
  const periodos = periodosCompletos(d, desde)
  const extremo = (mejorQue) => periodos.reduce((m, p) => (!m || mejorQue(p.progreso, m.progreso) ? p : m), null)
  const base = { tipo, periodo: periodoDeHabito(habito), periodos: periodos.length }

  if (tipo === 'veces') {
    const diario = habito.frecuencia === 'DIARIA'
    const dias = diario ? d.periodos : []
    const cumplidos = periodos.filter((p) => p.cumplido).length
    // Sin nada que contar, null («—») en lugar de 0. En los diarios se cuentan días sueltos
    const hayDatos = (diario ? dias : periodos).length > 0
    const contar = (n) => (hayDatos ? n : null)
    return {
      ...base,
      hechas: contar(diario ? dias.filter((p) => p.cumplido).length : periodos.reduce((t, p) => t + p.progreso, 0)),
      falladas: contar(diario
        ? dias.filter((p) => !p.cumplido).length
        : periodos.reduce((t, p) => t + Math.max(p.objetivo - p.progreso, 0), 0)),
      cumplidos,
      porcentaje: periodos.length ? cumplidos / periodos.length : null,
    }
  }

  const comunes = {
    ...base,
    media: media(periodos.map((p) => p.progreso)),
    maximo: extremo((a, b) => a > b),
  }
  if (tipo === 'limite') {
    const superados = periodos.filter((p) => p.excedido ?? p.progreso > p.objetivo + 1e-4).length
    return { ...comunes, superados: periodos.length ? superados : null }
  }
  const campo = campoDe(habito)
  const enRango = rango(maxF(desde, habito.fecha_inicio), hoy)
  return {
    ...comunes,
    peor: extremo((a, b) => a < b),
    total: sumaRegistrada(d, desde, hoy),
    diasConRegistro: enRango.filter((f) => (registros.get(f)?.[campo] ?? 0) > 0).length,
  }
}

/** Semana o mes en curso frente al anterior: la misma regla que en Estadísticas, más lo registrado. */
export function comparativaDeHabito(d, hoy) {
  const c = comparativa([d], hoy, periodoDeHabito(d.habito))
  if (!c) return null
  const con = (t) => ({ ...t, registrado: sumaRegistrada(d, t.desde, t.hasta) })
  return { actual: con(c.actual), anterior: con(c.anterior) }
}

export const tendenciaDeHabito = (d, hoy) => tendencia([d], hoy)[0]

/** Un estado por día del rango. Hoy queda «en curso» salvo que esté en pausa o no toque. */
export function mapaHabito(d, desde, hoy) {
  const campo = campoDe(d.habito)
  return rango(desde, hoy).map((fecha) => {
    const estado = estadoDia(d, fecha)
    return {
      fecha,
      estado: fecha === hoy && estado !== 'pausa' && estado !== 'fuera' ? 'enCurso' : estado,
      valor: campo ? d.registros.get(fecha)?.[campo] ?? null : null,
    }
  })
}

// ── Semanas y meses cumplidos, fallados y superados (H6f): solo cómo se dibujan ──

/**
 * En los semanales y mensuales, un resultado por periodo cerrado del rango. [real] es lo hecho frente
 * al objetivo sin limitar; [pct], el que ya contaba, hasta 1. Un periodo sin ningún día activo, que el
 * cálculo se salta, sale como «pausa».
 */
export function resultadosPorPeriodo(d, desde) {
  const { habito, hoy } = d
  if (!esPeriodico(habito)) return []
  const por = habito.frecuencia
  const fin = finHistorico(por, hoy)
  if (habito.fecha_inicio > fin) return []
  const cerrados = new Map(d.periodos.map((p) => [periodoDe(por, p.inicio).inicio, p]))
  const lista = []
  for (let p = periodoDe(por, maxF(habito.fecha_inicio, desde)); p.inicio <= fin; p = periodoDe(por, sumarDias(p.fin, 1))) {
    const base = { clave: p.inicio, inicio: maxF(p.inicio, habito.fecha_inicio) }
    const c = cerrados.get(p.inicio)
    if (!c) {
      lista.push({ ...base, estado: 'pausa' })
      continue
    }
    const real = c.objetivo > 0 ? c.progreso / c.objetivo : c.pct
    const estado = real < 1 - 1e-9 ? 'fallada' : real > 1 + 1e-9 ? 'superada' : 'cumplida'
    lista.push({ ...base, estado, real, progreso: c.progreso, objetivo: c.objetivo, pct: Math.min(c.pct, 1) })
  }
  return lista
}

/** El tanto por ciento real, sin que el redondeo convierta en 100 lo que no llega o se pasa. */
export function porCienReal(real) {
  const entero = Math.round(real * 100)
  if (real < 1 - 1e-9) return Math.min(entero, 99)
  return real > 1 + 1e-9 ? Math.max(entero, 101) : 100
}

/** «1 vez de 1», «27.893 de 49.000 Pasos». */
export function textoValorReal(habito, { progreso, objetivo }) {
  if (habito.tipo_objetivo === 'CUANTITATIVO') {
    return `${numero(progreso)} de ${numero(objetivo)}${habito.unidad ? ` ${habito.unidad}` : ''}`
  }
  return `${numero(progreso)} ${progreso === 1 ? 'vez' : 'veces'} de ${numero(objetivo)}`
}

/**
 * El mapa de un semanal o mensual: un día con actividad se pinta según cómo acabó su periodo, y los
 * días sin actividad de un periodo no cumplido llevan un tinte suave («semanaNoVacio»).
 * [clase] es la del dibujo; [resultado], el estado del periodo («enCurso» si no ha terminado) o null.
 */
export function mapaPorPeriodos(d, desde, hoy) {
  const por = d.habito.frecuencia
  const resultados = new Map(resultadosPorPeriodo(d, desde).map((r) => [r.clave, r]))
  const actual = periodoDe(por, hoy).inicio
  return mapaHabito(d, desde, hoy).map((dia) => {
    // Hoy sale «en curso» en el mapa: para saber si hubo actividad hace falta su estado
    const estado = dia.fecha === hoy ? estadoDia(d, hoy) : dia.estado
    const { inicio } = periodoDe(por, dia.fecha)
    if (estado === 'sinActividad' && inicio !== actual && resultados.get(inicio)?.estado === 'fallada') {
      return { ...dia, resultado: resultados.get(inicio), clase: 'semanaNoVacio' }
    }
    if (estado !== 'cumplido') return { ...dia, resultado: null, clase: dia.estado }
    if (inicio === actual) return { ...dia, estado, resultado: { estado: 'enCurso' }, clase: 'semanaCurso' }
    const resultado = resultados.get(inicio)
    return { ...dia, estado, resultado, clase: resultado.estado === 'fallada' ? 'semanaNo' : 'cumplido' }
  })
}

/**
 * {total, periodos} en tanto por ciento cuando lo hecho de más en unos periodos compensa otros y el
 * total difiere del porcentaje de periodos cumplidos; si no, null. Solo pasa en los «sin tope».
 */
export function notaCompensa(d, desde) {
  if (!esPeriodico(d.habito) || d.habito.tipo_medicion !== 'PROPORCIONAL_SIN_TOPE') return null
  const completos = periodosCompletos(d, desde)
  if (completos.length === 0 || !d.periodos.some((p) => p.pct > 1)) return null
  const total = enTantoPorCiento(d.pct)
  const periodos = enTantoPorCiento(completos.filter((p) => p.cumplido).length / completos.length)
  return total > periodos ? { total, periodos } : null
}

/**
 * Versiones del objetivo y pausas, de la más reciente a la más antigua. [sinInicial]: null, «actual»
 * (no hay versiones: se usa el objetivo de ahora) o «antigua» (antes de la primera se usa esa).
 */
export function historialDeHabito({ habito, versiones, pausas }, hoy) {
  let sinInicial = null
  if (versiones.length === 0) sinInicial = 'actual'
  else if (versiones[0].fecha_inicio > habito.fecha_inicio) sinInicial = 'antigua'
  return {
    sinInicial,
    versiones: [...versiones].reverse(),
    // Una pausa programada todavía no es historia: se anuncia aparte
    pausas: pausas.filter((p) => p.fecha_inicio <= hoy).reverse().map((p) => ({
      inicio: p.fecha_inicio,
      // Las pausas son [inicio, fin): el último día en pausa es el anterior
      fin: p.fecha_fin ? sumarDias(p.fecha_fin, -1) : null,
      dias: Math.max(diasEntre(p.fecha_inicio, p.fecha_fin ?? sumarDias(hoy, 1)), 0),
    })),
  }
}

export const mesesParciales = (desde, hoy) => desde > inicioMes(desde) || hoy < sumarDias(inicioMes(sumarDias(inicioMes(hoy), 32)), -1)

/** Por cada tarea, los días hechos sobre los registrados dentro del rango, como en el detalle antiguo. */
export const tareasDeHabito = ({ habito, hoy }, tareas, registrosTareas, desde) => cumplimientoTareas(
  tareas.filter((t) => t.habito_id === habito.id), registrosTareas, maxF(desde, habito.fecha_inicio), hoy)

/**
 * La cantidad de cada día del rango (0 sin registro) y, en los diarios, el objetivo del día.
 * null si el hábito no va por cantidad.
 */
export function valoresDiarios({ habito, registros, hoy }, desde) {
  const campo = campoDe(habito)
  if (!campo) return null
  const objetivo = habito.frecuencia !== 'DIARIA' ? null
    : tipoDeHabito(habito) === 'limite' ? habito.limite_maximo : habito.objetivo_valor ?? habito.veces_por_dia
  return {
    objetivo,
    dias: rango(maxF(desde, habito.fecha_inicio), hoy).map((f) => ({ fecha: f, valor: registros.get(f)?.[campo] ?? 0 })),
  }
}

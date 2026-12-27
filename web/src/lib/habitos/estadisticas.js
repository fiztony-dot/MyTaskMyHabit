// Cálculos de la pestaña «Estadísticas» (docs/HABITOS_MIGRACION.md, sección 13). Funciones puras sobre
// lo que devuelve analizar(); las cifras salen de las reglas de calculo.js.
import {
  aplicaEn, enTantoPorCiento, estaPausada, estadoDia, evolucion, periodoActual, periodosCerrados,
  porcentaje, porcentajeGeneral, porcentajeLimite, unidadPeriodo, finHistorico, periodoDe,
} from './calculo.js'
import { diasEntre, inicioMes, lunes, maxF, minF, rango, sumarDias, sumarMeses, finMes, formatear } from './fechas.js'
import { numero } from './textos.js'

export const DIAS_TENDENCIA = 30
export const DIAS_ANTERIORES = 90
export const UMBRAL_TENDENCIA = 5
export const MINIMO_DIAS = 14

const diasAplicablesEn = ({ habito, pausas }, desde, hasta) =>
  rango(maxF(desde, habito.fecha_inicio), hasta).filter((f) => !estaPausada(pausas, f) && aplicaEn(habito, f)).length

// ── Mapa de calor ───────────────────────────────────────────────────────────

const nivelDe = (hechos, total) => {
  if (total === 0) return null
  const p = hechos / total
  if (p === 0) return 0
  if (p < 0.5) return 1
  if (p < 0.75) return 2
  return p < 1 ? 3 : 4
}

/** Por cada día del rango, cuántos hábitos diarios aplicables se cumplieron. */
export function mapaCalor(datos, desde, hoy) {
  const diarios = datos.filter((d) => d.habito.frecuencia === 'DIARIA')
  return rango(desde, hoy).map((fecha) => {
    let hechos = 0
    let total = 0
    for (const d of diarios) {
      const estado = estadoDia(d, fecha)
      if (estado === 'pausa' || estado === 'fuera') continue
      total += 1
      if (estado === 'cumplido' || estado === 'sinRegistroCumplido') hechos += 1
    }
    return { fecha, hechos, total, nivel: nivelDe(hechos, total), enCurso: fecha === hoy }
  })
}

// ── Categorías y ranking ────────────────────────────────────────────────────

// porcentajeGeneral devuelve 0 tanto si todo va mal como si nada pesa: se distingue aquí
const general = (lista, hoy) =>
  porcentajeGeneral(lista.map((x) => ({ ...x, pct: 1 })), hoy) === 0 ? null : porcentajeGeneral(lista, hoy)

/** Cumplimiento del rango y por mes de cada categoría, ponderado como el global. */
export function porCategoria(datos, categorias, desde, hoy) {
  const conocidas = new Set(categorias.map((c) => c.id))
  return [...categorias, { id: null, nombre: 'Sin categoría' }]
    .map((c) => {
      const habitos = datos.filter((d) => (c.id == null
        ? !conocidas.has(d.habito.categoria_id)
        : d.habito.categoria_id === c.id))
      const meses = new Map()
      for (const d of habitos) {
        for (const m of evolucion(d.periodos, 'mes', Infinity)) {
          if (m.inicio < inicioMes(desde)) continue
          if (!meses.has(m.inicio)) meses.set(m.inicio, [])
          meses.get(m.inicio).push({ habito: d.habito, dias: d.dias, pct: m.valor })
        }
      }
      return {
        id: c.id,
        nombre: c.nombre,
        habitos: habitos.length,
        pct: general(habitos, hoy),
        meses: [...meses.keys()].sort()
          .map((inicio) => ({ inicio, valor: general(meses.get(inicio), hoy), enCurso: inicio === inicioMes(hoy) }))
          .filter((m) => m.valor != null),
      }
    })
    .filter((c) => c.habitos > 0)
}

/** De mayor a menor cumplimiento; los que no tienen periodos cerrados, al final. */
export function ranking(datos, categoria = null) {
  return datos
    .filter((d) => categoria == null || d.habito.categoria_id === categoria)
    .map((d) => ({ id: d.habito.id, nombre: d.habito.nombre, pct: d.pct, sinDatos: d.periodos.length === 0 }))
    .sort((a, b) => a.sinDatos - b.sinDatos || b.pct - a.pct || a.nombre.localeCompare(b.nombre, 'es'))
}

// ── Tendencia ───────────────────────────────────────────────────────────────

export function ventanasTendencia(hoy) {
  const desde = sumarDias(hoy, -DIAS_TENDENCIA)
  return {
    reciente: [desde, sumarDias(hoy, -1)],
    anterior: [sumarDias(desde, -DIAS_ANTERIORES), sumarDias(desde, -1)],
  }
}

/** Últimos 30 días frente a los 90 anteriores. No depende del rango elegido. */
export function tendencia(datos, hoy) {
  const { reciente, anterior } = ventanasTendencia(hoy)
  return datos.map((d) => {
    const periodos = periodosCerrados(d, anterior[0])
    // Un periodo pertenece al tramo en el que termina
    const [ahora, antes] = [reciente, anterior].map(([a, b]) => ({
      dias: diasAplicablesEn(d, a, b),
      periodos: periodos.filter((p) => p.fin >= a && p.fin <= b),
    }))
    const base = { id: d.habito.id, nombre: d.habito.nombre }
    if ([ahora, antes].some((t) => t.dias < MINIMO_DIAS || t.periodos.length === 0)) return { ...base, sentido: 'sinDatos' }
    const pctAhora = enTantoPorCiento(porcentaje(d.habito, ahora.periodos))
    const pctAntes = enTantoPorCiento(porcentaje(d.habito, antes.periodos))
    const puntos = pctAhora - pctAntes
    const sentido = puntos >= UMBRAL_TENDENCIA ? 'sube' : puntos <= -UMBRAL_TENDENCIA ? 'baja' : 'igual'
    return { ...base, sentido, puntos, ahora: pctAhora, antes: pctAntes }
  })
}

// ── Comparativa de periodos ─────────────────────────────────────────────────

/** Avance hasta [hasta] del periodo que lo contiene, sobre el objetivo entero. */
function avance(d, hasta) {
  const { progreso, objetivo, cumplido } = periodoActual({ ...d, hoy: hasta })
  const { habito } = d
  let ratio
  if (habito.tipo_objetivo === 'LIMITE_MAXIMO') ratio = Math.min(porcentajeLimite(progreso, objetivo, habito.tramos_limite) / 100, 1)
  else ratio = objetivo > 0 ? Math.min(progreso / objetivo, 1) : 0
  return { ratio, cumplido }
}

/** { ratio, cumplido } de un hábito entre [a] y [b], o null si no entra en la comparativa. */
function enTramo(d, tipo, a, b) {
  const { habito } = d
  if (diasAplicablesEn(d, a, b) === 0) return null
  if (habito.frecuencia === 'DIARIA') {
    const periodos = periodosCerrados({ ...d, hoy: sumarDias(b, 1) }, a).filter((p) => p.fin >= a && p.fin <= b)
    if (periodos.length === 0) return null
    return {
      ratio: periodos.reduce((t, p) => t + Math.min(p.pct, 1), 0) / periodos.length,
      cumplido: periodos.every((p) => p.cumplido),
    }
  }
  if (habito.frecuencia === 'MENSUAL') return tipo === 'mes' ? avance(d, b) : null
  if (tipo === 'semana') return avance(d, b)
  // Semanales en la comparativa de mes: las semanas que empiezan en el tramo
  const semanas = rango(a, b)
    .filter((f) => f === lunes(f))
    .map((f) => [f, minF(sumarDias(f, 6), b)])
    .filter(([s, e]) => diasAplicablesEn(d, s, e) > 0)
    .map(([, e]) => avance(d, e))
  if (semanas.length === 0) return null
  return {
    ratio: semanas.reduce((t, s) => t + s.ratio, 0) / semanas.length,
    cumplido: semanas.every((s) => s.cumplido),
  }
}

/**
 * Semana o mes en curso frente al anterior, solo con días terminados (hasta ayer) y hasta el
 * mismo día en los dos. Devuelve null si el periodo en curso aún no tiene días terminados.
 */
export function comparativa(datos, hoy, tipo) {
  const inicio = tipo === 'semana' ? lunes(hoy) : inicioMes(hoy)
  const hasta = sumarDias(hoy, -1)
  if (hasta < inicio) return null
  const previo = tipo === 'semana' ? sumarDias(inicio, -7) : sumarMeses(inicio, -1)
  const hastaPrevio = tipo === 'semana'
    ? sumarDias(hasta, -7)
    : minF(sumarDias(previo, diasEntre(inicio, hasta)), finMes(previo))

  const resumen = (a, b) => {
    const lista = datos.flatMap((d) => {
      const r = enTramo(d, tipo, a, b)
      return r ? [{ habito: d.habito, dias: d.dias, pct: r.ratio, cumplido: r.cumplido }] : []
    })
    return {
      desde: a,
      hasta: b,
      pct: general(lista, hoy),
      cumplidos: lista.filter((x) => x.cumplido).length,
      total: lista.length,
    }
  }
  return { actual: resumen(inicio, hasta), anterior: resumen(previo, hastaPrevio) }
}

// ── Pausas ──────────────────────────────────────────────────────────────────

/** Hábitos con alguna pausa en el rango o en pausa ahora. */
export function resumenPausas(datos, desde, hoy) {
  return datos
    .map(({ habito, pausas }) => {
      const inicio = maxF(desde, habito.fecha_inicio)
      const abierta = pausas.find((p) => p.fecha_fin == null)
      return {
        id: habito.id,
        nombre: habito.nombre,
        dias: rango(inicio, hoy).filter((f) => estaPausada(pausas, f)).length,
        // Las pausas son [inicio, fin)
        pausas: pausas.filter((p) => p.fecha_inicio <= hoy && (p.fecha_fin == null || p.fecha_fin > inicio)).length,
        desdeCuando: habito.pausado ? abierta?.fecha_inicio ?? habito.fecha_inicio_pausa ?? null : null,
        enPausa: !!habito.pausado,
      }
    })
    .filter((x) => x.pausas > 0 || x.enPausa)
    .sort((a, b) => b.dias - a.dias || a.nombre.localeCompare(b.nombre, 'es'))
}

// ── Cumplimiento mensual por hábito ─────────────────────────────────────────

const mesYAnio = (f) => formatear(f, { month: 'short', year: 'numeric' }).replace('.', '')

/**
 * Lectura de una barra: «mar 2026: 12 de 31 días · 39 %» (periodos del mes cumplidos al 100 %) o, por
 * cantidad, «mar 2026: 120 de 150 páginas · 80 %» (lo sumado frente a los objetivos de esos periodos).
 */
export function textoMes(h, m) {
  const mes = `${mesYAnio(m.inicio)}${m.enCurso ? ' (en curso)' : ''}`
  if (m.valor == null) return `${mes}: sin datos`
  const cifras = h.porCantidad
    ? `${numero(m.cantidad)} de ${numero(m.objetivo)}${h.unidad ? ` ${h.unidad}` : ''}`
    : `${m.cumplidos} de ${m.total} ${unidadPeriodo(h.frecuencia, m.total)}`
  return `${mes}: ${cifras} · ${Math.round(m.valor * 100)} %`
}

// Periodos cerrados de cada mes que el cálculo se salta porque todos sus días están en pausa
function pausadosPorMes({ habito, pausas, hoy }, desde) {
  const { frecuencia, fecha_inicio: alta } = habito
  const meses = new Map()
  const fin = finHistorico(frecuencia, hoy)
  if (alta > fin) return meses
  for (let p = periodoDe(frecuencia, maxF(alta, desde)); p.inicio <= fin; p = periodoDe(frecuencia, sumarDias(p.fin, 1))) {
    const s = maxF(p.inicio, alta)
    if (!rango(s, minF(p.fin, fin)).every((f) => estaPausada(pausas, f))) continue
    // Un día que no tocaba no cuenta como pausa; el límite máximo no mira los días de la semana
    if (frecuencia === 'DIARIA' && habito.tipo_objetivo !== 'LIMITE_MAXIMO' && !aplicaEn(habito, s)) continue
    meses.set(inicioMes(s), (meses.get(inicioMes(s)) ?? 0) + 1)
  }
  return meses
}

/** Por qué un mes no tiene barra: 'alta' (aún no existía), 'pausa' (entero) o 'sinDatos'. */
function sinBarra({ habito, pausas, hoy }, inicio, enPausa) {
  if (finMes(inicio) < habito.fecha_inicio) return 'alta'
  return enPausa > 0 && (inicio !== inicioMes(hoy) || estaPausada(pausas, hoy)) ? 'pausa' : 'sinDatos'
}

/**
 * Cumplimiento del rango y de cada mes de cada hábito: los mismos periodos y la misma media mensual
 * que el panel por categoría. Un mes sin periodos cerrados (antes del alta o en pausa) queda en null.
 */
export function mensualPorHabito(datos, desde, hoy) {
  const meses = []
  for (let m = inicioMes(desde); m <= hoy; m = sumarMeses(m, 1)) meses.push(m)
  return datos.map((d) => {
    const valores = new Map(evolucion(d.periodos, 'mes', Infinity).map((g) => [g.inicio, g.valor]))
    const pausados = pausadosPorMes(d, desde)
    return {
      id: d.habito.id,
      nombre: d.habito.nombre,
      frecuencia: d.habito.frecuencia,
      categoriaId: d.habito.categoria_id,
      pausado: !!d.habito.pausado,
      porCantidad: d.habito.tipo_objetivo === 'CUANTITATIVO',
      unidad: d.habito.unidad ?? null,
      pct: d.pct,
      sinDatos: d.periodos.length === 0,
      meses: meses.map((inicio) => {
        const periodos = d.periodos.filter((p) => inicioMes(p.inicio) === inicio)
        const enPausa = pausados.get(inicio) ?? 0
        const valor = valores.get(inicio) ?? null
        return {
          inicio,
          valor,
          enPausa,
          hueco: valor == null ? sinBarra(d, inicio, enPausa) : null,
          cumplidos: periodos.filter((p) => p.cumplido).length,
          total: periodos.length,
          // Lo sumado y los objetivos de los mismos periodos, para los hábitos por cantidad
          cantidad: periodos.reduce((t, p) => t + p.progreso, 0),
          objetivo: periodos.reduce((t, p) => t + p.objetivo, 0),
          enCurso: inicio === inicioMes(hoy),
        }
      }),
    }
  })
}

const HUECOS = { alta: 'sin datos aún', pausa: 'mes entero en pausa', sinDatos: 'sin datos' }
const enPausaDe = (frecuencia, n) => `${n} ${unidadPeriodo(frecuencia, n)} en pausa`

/**
 * La lectura de [textoMes] con lo que explica la barra: cuántos periodos se cumplieron, cuántos hubo en
 * pausa y, si la barra no es esa fracción porque cuentan las partes hechas, que es un avance medio.
 */
export function lecturaMes(h, m) {
  if (m.valor == null) return `${mesYAnio(m.inicio)}: ${HUECOS[m.hueco]}`
  const base = textoMes(h, m)
  const corte = base.lastIndexOf(' · ')
  const cumplidas = h.frecuencia === 'SEMANAL' ? 'cumplidas' : 'cumplidos'
  let cifras = base.slice(0, corte)
  if (h.porCantidad) cifras += ` · ${m.cumplidos} de ${m.total} ${unidadPeriodo(h.frecuencia, m.total)} ${cumplidas}`
  else if (h.frecuencia !== 'DIARIA') cifras += ` ${cumplidas}`
  if (m.enPausa > 0) cifras += ` · ${enPausaDe(h.frecuencia, m.enPausa)}`
  const media = Math.round(m.valor * 100) !== Math.round(m.cumplidos / m.total * 100)
  return `${cifras}${base.slice(corte)}${media ? ' de avance medio' : ''}`
}

/**
 * Los meses de una categoría con lo que hay detrás de cada barra. [meses] son los de [porCategoria],
 * que no cambian; [habitos], los de [mensualPorHabito] que pertenecen a la categoría.
 */
export function desgloseCategoria(meses, habitos) {
  const valores = new Map(meses.map((m) => [m.inicio, m]))
  return (habitos[0]?.meses ?? []).map(({ inicio, enCurso }, i) => {
    const suyos = habitos.map((h) => h.meses[i])
    const suma = (campo) => suyos.reduce((t, m) => t + m[campo], 0)
    const valor = valores.get(inicio)?.valor ?? null
    const enPausa = suma('enPausa')
    let hueco = null
    if (valor == null) {
      if (suyos.every((m) => m.hueco === 'alta')) hueco = 'alta'
      else hueco = suyos.some((m) => m.hueco === 'pausa') && suma('total') === 0 ? 'pausa' : 'sinDatos'
    }
    return { inicio, enCurso, valor, hueco, enPausa, total: suma('total'), cumplidos: suma('cumplidos'), habitos: suyos.filter((m) => m.total > 0).length }
  })
}

export function lecturaCategoria(m) {
  const mes = `${mesYAnio(m.inicio)}${m.enCurso ? ' (en curso)' : ''}`
  if (m.valor == null) return `${mes}: ${HUECOS[m.hueco]}`
  const pausa = m.enPausa > 0 ? ` · ${m.enPausa} ${m.enPausa === 1 ? 'periodo' : 'periodos'} en pausa` : ''
  return `${mes}: ${Math.round(m.valor * 100)} % · media ponderada de ${m.habitos} ${m.habitos === 1 ? 'hábito' : 'hábitos'} · ${m.cumplidos} de ${m.total} ${m.total === 1 ? 'periodo cumplido' : 'periodos cumplidos'}${pausa}`
}

/** «3/4» sobre las barras de un hábito que no llegan al 100 %. */
export const rotuloMes = (m) => (m.valor != null && Math.round(m.valor * 100) < 100 ? `${m.cumplidos}/${m.total}` : null)

/** «Evaluables», «Cumplidos», «En pausa» y «%» de un mes, para las tablas. */
export const celdasMes = (m) => (m.hueco === 'alta'
  ? ['—', '—', '—', HUECOS.alta]
  : [m.total, m.cumplidos, m.enPausa, m.valor == null ? (m.hueco === 'pausa' ? 'pausa' : '—') : `${Math.round(m.valor * 100)} %`])

/**
 * Las tarjetas en grupos: uno por categoría con hábitos o, con «peor», uno solo de menor a mayor
 * cumplimiento, con los que no tienen periodos cerrados al final. Los empates conservan el orden de llegada.
 */
export function ordenarPorHabito(lista, categorias, orden) {
  if (orden === 'peor') return [{ id: 'peor', nombre: null, habitos: [...lista].sort((a, b) => !!a.sinDatos - !!b.sinDatos || a.pct - b.pct) }]
  const conocidas = new Set(categorias.map((c) => c.id))
  return [...categorias, { id: null, nombre: 'Sin categoría' }]
    .map((c) => ({
      id: c.id,
      nombre: c.nombre,
      habitos: lista.filter((h) => (c.id == null ? !conocidas.has(h.categoriaId) : h.categoriaId === c.id)),
    }))
    .filter((c) => c.habitos.length > 0)
}

// Reglas de cálculo de Hábitos, copiadas de Android (ver docs/HABITOS_MIGRACION.md, sección 12).
// Funciones puras: «hoy» se recibe siempre como parámetro.
import {
  sumarDias, diasEntre, diaSemana, lunes, inicioMes, finMes, diasDelMes, sumarMeses, maxF, minF, rango,
} from './fechas.js'

// kotlin.math.round redondea la mitad al par; Math.round, hacia arriba
export function redondear(x) {
  const base = Math.floor(x)
  const resto = x - base
  if (resto > 0.5) return base + 1
  if (resto < 0.5) return base
  return base % 2 === 0 ? base : base + 1
}

const esLimite = (h) => h.tipo_objetivo === 'LIMITE_MAXIMO'
const esCuantitativo = (h) => h.tipo_objetivo === 'CUANTITATIVO'

export function diasAplicables(dias) {
  const lista = new Set(String(dias ?? '').split(',').map((t) => parseInt(t, 10)).filter((n) => n >= 1 && n <= 7))
  return lista.size > 0 && lista.size < 7 ? lista : null
}

export function aplicaEn(habito, fecha) {
  const dias = diasAplicables(habito.dias_semana)
  return !dias || dias.has(diaSemana(fecha))
}

/** Las pausas son intervalos [inicio, fin). */
export const estaPausada = (pausas, fecha) =>
  pausas.some((p) => fecha >= p.fecha_inicio && (p.fecha_fin == null || fecha < p.fecha_fin))

export function periodoDe(frecuencia, fecha) {
  if (frecuencia === 'SEMANAL') return { inicio: lunes(fecha), fin: sumarDias(lunes(fecha), 6) }
  if (frecuencia === 'MENSUAL') return { inicio: inicioMes(fecha), fin: finMes(fecha) }
  return { inicio: fecha, fin: fecha }
}

const cubre = (p, fecha) => fecha >= p.fecha_inicio && (p.fecha_fin == null || fecha < p.fecha_fin)

/** La próxima pausa que todavía no ha empezado, o null. */
export const pausaProgramada = (pausas, hoy) => pausas
  .filter((p) => p.fecha_inicio > hoy && (p.fecha_fin == null || p.fecha_fin > p.fecha_inicio))
  .reduce((m, p) => (!m || p.fecha_inicio < m.fecha_inicio ? p : m), null)

/**
 * El hábito con `pausado` según las fechas, como en Android: está en pausa si hoy cae dentro de un
 * periodo. Lo que llega de la nube puede ir por detrás del calendario.
 */
export function conEstadoDePausa(habito, pausas, hoy) {
  if (habito.archivado) return habito
  const vigente = pausas.filter((p) => cubre(p, hoy)).reduce((m, p) => (!m || p.fecha_inicio > m.fecha_inicio ? p : m), null)
  if (vigente) {
    return habito.pausado ? habito : { ...habito, pausado: true, fecha_inicio_pausa: vigente.fecha_inicio, fecha_fin_pausa: vigente.fecha_fin }
  }
  if (!habito.pausado) return habito
  // Marcado como en pausa antes de que empiece
  if (habito.fecha_inicio_pausa > hoy) return { ...habito, pausado: false, fecha_inicio_pausa: null, fecha_fin_pausa: null }
  // La pausa tenía fecha de fin y ya ha llegado
  const terminada = pausas.find((p) => p.fecha_inicio === habito.fecha_inicio_pausa && p.fecha_fin != null && p.fecha_fin <= hoy)
  return terminada ? { ...habito, pausado: false, fecha_fin_pausa: terminada.fecha_fin } : habito
}

/** Último día del periodo anterior al actual. */
export const finHistorico = (frecuencia, hoy) => sumarDias(periodoDe(frecuencia, hoy).inicio, -1)

export function versionPara(habito, versiones, fecha) {
  if (versiones.length === 0) return habito
  for (let i = versiones.length - 1; i >= 0; i--) if (versiones[i].fecha_inicio <= fecha) return versiones[i]
  return versiones[0]
}

export function porcentajeLimite(valor, limite, tramos) {
  if (limite <= 0) return 100
  if (Math.abs(valor - limite) < 0.0001) return 100
  if (tramos == null) return valor <= limite ? 100 : 0
  const lista = typeof tramos === 'string' ? JSON.parse(tramos) : tramos
  for (const t of [...lista].sort((a, b) => a.desde - b.desde)) {
    const desdeOk = t.desde === 0 ? valor >= t.desde : valor > t.desde
    if (desdeOk && (t.hasta == null || valor <= t.hasta)) return t.porcentaje
  }
  return valor <= limite ? 100 : 0
}

const registrosEntre = (registros, desde, hasta) => {
  const lista = []
  for (const d of rango(desde, hasta)) if (registros.has(d)) lista.push(registros.get(d))
  return lista
}
const suma = (lista, campo) => lista.reduce((t, r) => t + (r[campo] ?? 0), 0)
const completados = (lista) => lista.filter((r) => r.completado).length
const diasActivos = (pausas, desde, hasta) => rango(desde, hasta).filter((d) => !estaPausada(pausas, d)).length

const objetivoCantidad = (v) => v.objetivo_valor ?? v.veces_por_dia
const objetivoDeVersion = (habito, v, activos) => {
  if (habito.frecuencia === 'MENSUAL' && v.objetivo_porcentaje_dias != null) {
    return Math.ceil(activos * v.objetivo_porcentaje_dias / 100)
  }
  return esCuantitativo(habito) ? objetivoCantidad(v) : v.veces_por_dia
}

/**
 * Periodos cerrados con algún día activo, con su cumplimiento. Es el equivalente de
 * obtenerDesgloseHistorico. Con [desde] se limita a los periodos que llegan hasta esa fecha
 * (enteros); sin él, todos, como en el móvil.
 *
 * ctx: { habito, versiones (por fecha ascendente), pausas, registros: Map<fecha, registro>, hoy }
 */
export function periodosCerrados({ habito, versiones, pausas, registros, hoy }, desde = null) {
  const inicio = habito.fecha_inicio
  const fin = finHistorico(habito.frecuencia, hoy)
  if (inicio > fin) return []

  const diario = habito.frecuencia === 'DIARIA'
  const limite = esLimite(habito)
  const sinTope = habito.tipo_medicion === 'PROPORCIONAL_SIN_TOPE'
  const binario = !limite && habito.tipo_medicion === 'BINARIO'
  const primero = desde == null ? inicio : maxF(inicio, periodoDe(habito.frecuencia, maxF(inicio, desde)).inicio)
  const periodos = []

  for (let p = periodoDe(habito.frecuencia, primero); p.inicio <= fin; p = periodoDe(habito.frecuencia, sumarDias(p.fin, 1))) {
    const s = maxF(p.inicio, inicio)
    const e = minF(p.fin, fin)
    const activos = diasActivos(pausas, s, e)
    // En diarios, Límite Máximo no mira los días de la semana (igual que Android)
    if (activos === 0 || (diario && !limite && !aplicaEn(habito, s))) continue

    // En semanas, la versión del límite se busca por el lunes aunque el hábito empiece después
    const v = versionPara(habito, versiones, limite && habito.frecuencia === 'SEMANAL' ? p.inicio : s)
    const lista = registrosEntre(registros, s, e)
    let progreso
    let objetivo
    let ratio

    if (limite) {
      const base = v.limite_maximo ?? habito.limite_maximo ?? 0
      objetivo = habito.frecuencia === 'MENSUAL' && s > p.inicio ? base * activos / diasDelMes(s) : base
      progreso = suma(lista, 'valor_decimal')
      ratio = porcentajeLimite(progreso, objetivo, v.tramos_limite ?? habito.tramos_limite) / 100
    } else if (diario) {
      const r = lista[0]
      objetivo = esCuantitativo(habito) ? objetivoCantidad(v) : 1
      progreso = esCuantitativo(habito) ? (r?.valor_progreso ?? 0) : r?.completado ? 1 : 0
      if (esCuantitativo(habito) && (binario || objetivo > 0)) ratio = binario && objetivo <= 0 ? 1 : progreso / objetivo
      else ratio = r?.completado ? 1 : 0
    } else {
      objetivo = objetivoDeVersion(habito, v, activos)
      progreso = esCuantitativo(habito) ? suma(lista, 'valor_progreso') : completados(lista)
      if (objetivo > 0) ratio = progreso / objetivo
      else ratio = binario ? 1 : 0
    }

    const cumplido = ratio >= 1 - 1e-9
    let pct
    if (limite) pct = ratio
    else if (binario) pct = cumplido ? 1 : 0
    else pct = sinTope ? Math.max(ratio, 0) : Math.min(Math.max(ratio, 0), 1)
    periodos.push({ inicio: s, fin: e, progreso, objetivo, pct, cumplido })
  }
  return periodos
}

/** Porcentaje histórico (0 a 1), redondeado igual que la tarjeta del móvil. */
export function porcentaje(habito, periodos) {
  if (periodos.length === 0) return 0
  return Math.min(Math.max(Math.fround(mediaDePeriodos(habito, periodos).entero / 100), 0), 1)
}

/**
 * La cifra de un hábito en el rango, o null si no hay nada que medir (y entonces no entra en ningún
 * promedio). Como el móvil, que deja fuera al que aún no ha cerrado ningún periodo: uno que ya los ha
 * cerrado por fecha pero los tiene todos en pausa cuenta como 0. [periodos] son los del rango.
 */
export function cifraDelRango(ctx, periodos) {
  const { habito, hoy } = ctx
  if (periodos.length > 0) return porcentaje(habito, periodos)
  const yaCerro = habito.fecha_inicio <= finHistorico(habito.frecuencia, hoy)
  return yaCerro && periodosCerrados(ctx).length === 0 ? 0 : null
}

/** Los pasos de porcentaje(): la suma de lo que vale cada periodo y su media en tanto por ciento. */
export function mediaDePeriodos(habito, periodos) {
  const binario = !esLimite(habito) && habito.tipo_medicion === 'BINARIO'
  const suma = periodos.reduce((t, p) => t + p.pct, 0)
  const entero = binario
    ? redondear(Math.fround(Math.fround(suma / periodos.length) * 100))
    : redondear(suma / periodos.length * 100)
  return { binario, suma, entero }
}

export const enTantoPorCiento = (fraccion) => redondear(Math.fround(fraccion * 100))

export function rachas(periodos) {
  let actual = 0
  let mejor = 0
  for (const p of periodos) {
    actual = p.cumplido ? actual + 1 : 0
    mejor = Math.max(mejor, actual)
  }
  return { actual, mejor }
}

export function diasVidaEfectivos({ habito, pausas, hoy }) {
  const fin = finHistorico(habito.frecuencia, hoy)
  if (habito.fecha_inicio > fin) return 1
  return Math.max(diasActivos(pausas, habito.fecha_inicio, fin), 1)
}

/**
 * El peso de un hábito en el % general, o null si no entra (sin periodos cerrados en su vida o en
 * pausa desde hace 180 días o más). { base, peso, diasEnPausa (null si no está en pausa) }
 */
export function pesoEnGeneral({ habito, dias }, hoy) {
  if (habito.fecha_inicio > finHistorico(habito.frecuencia, hoy)) return null
  const base = Math.min(dias, 180) * habito.dificultad
  if (!habito.pausado || !habito.fecha_inicio_pausa) return { base, peso: base, diasEnPausa: null }
  const diasEnPausa = Math.max(diasEntre(habito.fecha_inicio_pausa, hoy), 0)
  const peso = Math.trunc(base * Math.max(0, (180 - diasEnPausa) / 180))
  return peso <= 0 ? null : { base, peso, diasEnPausa }
}

/**
 * % general ponderado (datosCalculos de Android). [datos]: { habito, pct, dias }. Los que no tienen
 * cifra (pct null) no suman ni arriba ni al peso; null si ninguno pesa.
 */
export function porcentajeGeneral(datos, hoy) {
  let total = 0
  let pesos = 0
  for (const dato of datos) {
    const w = pesoEnGeneral(dato, hoy)
    if (!w || dato.pct == null) continue
    total += dato.pct * w.peso
    pesos += w.peso
  }
  return pesos > 0 ? Math.fround(total / pesos) : null
}

/** Progreso del periodo en curso, como la tarjeta de la vista Hoy (definición actual). */
export function periodoActual({ habito, pausas, registros, hoy }) {
  const p = periodoDe(habito.frecuencia, hoy)
  const lista = registrosEntre(registros, maxF(p.inicio, habito.fecha_inicio), hoy)
  if (esLimite(habito)) {
    let limite = habito.limite_maximo ?? 0
    const inicio = habito.fecha_inicio
    if (habito.frecuencia === 'MENSUAL' && inicio > p.inicio && inicio.slice(0, 7) === hoy.slice(0, 7)) {
      limite = limite * (diasDelMes(hoy) - +inicio.slice(8) + 1) / diasDelMes(hoy)
    }
    const progreso = suma(lista, 'valor_decimal')
    return { progreso, objetivo: limite, cumplido: progreso <= limite }
  }
  let objetivo
  if (esCuantitativo(habito)) objetivo = objetivoCantidad(habito)
  else if (habito.frecuencia === 'DIARIA') objetivo = 1
  else if (habito.objetivo_porcentaje_dias != null) {
    const largo = diasEntre(p.inicio, p.fin) + 1
    objetivo = Math.max(Math.ceil(largo * habito.objetivo_porcentaje_dias / 100), 1)
  } else objetivo = habito.veces_por_dia
  const progreso = esCuantitativo(habito) ? suma(lista, 'valor_progreso') : completados(lista)
  return { progreso, objetivo, cumplido: progreso >= objetivo }
}

/**
 * «Crítico» (HabitoAlertaEvaluador, sin la hora de la alerta): objetivo semanal o mensual que
 * solo se alcanza si se cumple en todos los días que quedan, o que ya no se alcanza.
 */
export function esCritico({ habito, registros, hoy }) {
  if (habito.frecuencia === 'DIARIA' || esLimite(habito) || habito.pausado) return false
  if (habito.fecha_inicio > hoy || !aplicaEn(habito, hoy) || registros.get(hoy)?.completado) return false
  const p = periodoDe(habito.frecuencia, hoy)
  const restantes = rango(hoy, p.fin).filter((d) => aplicaEn(habito, d)).length
  const lista = registrosEntre(registros, p.inicio, hoy)
  if (esCuantitativo(habito)) {
    const objetivo = Math.max(objetivoCantidad(habito), 1)
    return suma(lista, 'valor_progreso') < objetivo && restantes <= 1
  }
  const largo = diasEntre(p.inicio, p.fin) + 1
  const objetivo = habito.objetivo_porcentaje_dias != null
    ? Math.ceil(largo * habito.objetivo_porcentaje_dias / 100)
    : Math.max(objetivoCantidad(habito), 1)
  return completados(lista) + restantes <= objetivo
}

/**
 * Estado de un día: la única regla, que usan la tarjeta, la mini-semana, el calendario y el
 * detalle. Dice si ese día hubo actividad; el objetivo de la semana o del mes va aparte
 * (periodoActual).
 */
export function estadoDia({ habito, versiones, pausas, registros, hoy }, fecha) {
  if (fecha === hoy && habito.pausado) return 'pausa'
  // Antes del inicio no se cuenta nada, tampoco el «cumplido sin registro»
  if (fecha < habito.fecha_inicio || fecha > hoy) return 'fuera'
  if (estaPausada(pausas, fecha)) return 'pausa'
  const r = registros.get(fecha)
  if (esLimite(habito)) {
    if (!r) return 'sinRegistroCumplido'
    const v = versionPara(habito, versiones, fecha)
    const limite = v.limite_maximo ?? habito.limite_maximo ?? 0
    const pct = porcentajeLimite(r.valor_decimal, limite, v.tramos_limite ?? habito.tramos_limite)
    return pct >= 100 ? 'cumplido' : 'noCumplido'
  }
  const diario = habito.frecuencia === 'DIARIA'
  if (diario && !aplicaEn(habito, fecha)) return 'fuera'
  let hecho = !!r?.completado
  if (esCuantitativo(habito)) {
    hecho = diario
      ? (r?.valor_progreso ?? 0) >= objetivoCantidad(versionPara(habito, versiones, fecha))
      : (r?.valor_progreso ?? 0) > 0
  }
  if (hecho) return 'cumplido'
  if (!aplicaEn(habito, fecha)) return 'fuera'
  if (fecha === hoy) return 'pendiente'
  return diario ? 'noCumplido' : 'sinActividad'
}

export const estadoHoy = (ctx) => estadoDia(ctx, ctx.hoy)

/** De lunes a domingo de la semana en curso. */
export const semanaActual = (ctx) =>
  rango(lunes(ctx.hoy), sumarDias(lunes(ctx.hoy), 6)).map((fecha) => ({ fecha, estado: estadoDia(ctx, fecha) }))

/** Media de los periodos por semana o por mes (según la fecha de inicio de cada periodo). */
export function evolucion(periodos, por, cuantas = 12) {
  const grupos = new Map()
  for (const p of periodos) {
    const clave = por === 'semana' ? lunes(p.inicio) : inicioMes(p.inicio)
    const g = grupos.get(clave) ?? { inicio: clave, total: 0, n: 0 }
    g.total += Math.min(p.pct, 1)
    g.n += 1
    grupos.set(clave, g)
  }
  return [...grupos.values()].slice(-cuantas).map((g) => ({ inicio: g.inicio, valor: g.total / g.n }))
}

export function cumplimientoTareas(tareas, registrosTareas, desde, hoy) {
  return tareas.map((t) => {
    const lista = registrosTareas.filter((r) => r.tarea_id === t.id && r.fecha >= desde && r.fecha <= hoy)
    return { id: t.id, nombre: t.nombre, dias: lista.length, hechos: lista.filter((r) => r.completada).length }
  })
}

export const unidadPeriodo = (frecuencia, n) =>
  ({ DIARIA: ['día', 'días'], SEMANAL: ['semana', 'semanas'], MENSUAL: ['mes', 'meses'] })[frecuencia][n === 1 ? 0 : 1]

/** Primer día del rango elegido; [todo] usa el hábito más antiguo. */
export function inicioRango(clave, hoy, habitos) {
  if (clave === '30d') return sumarDias(hoy, -29)
  if (clave === '90d') return sumarDias(hoy, -89)
  if (clave === '12m') return sumarDias(sumarMeses(hoy, -12), +hoy.slice(8))
  return habitos.reduce((min, h) => minF(min, h.fecha_inicio), hoy)
}

/** Primer día que hay que descargar para calcular enteros el primer mes y la primera semana. */
export const inicioDescarga = (desde) => minF(inicioMes(desde), lunes(desde))

/** Junta definiciones y registros en lo que necesitan las pantallas. */
export function analizar(definiciones, registros, desde, hoy) {
  const porHabito = (lista) => lista.reduce((m, x) => m.set(x.habito_id, [...(m.get(x.habito_id) ?? []), x]), new Map())
  const versiones = porHabito(definiciones.versiones)
  const pausas = porHabito(definiciones.pausas)
  const dias = new Map()
  for (const r of registros) {
    if (!dias.has(r.habito_id)) dias.set(r.habito_id, new Map())
    dias.get(r.habito_id).set(r.fecha, r)
  }

  return definiciones.habitos
    .filter((h) => !h.archivado)
    .sort((a, b) => a.orden - b.orden || a.id - b.id)
    .map((guardado) => {
      const suyas = [...(pausas.get(guardado.id) ?? [])].sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio))
      const habito = conEstadoDePausa(guardado, suyas, hoy)
      const ctx = {
        habito,
        versiones: [...(versiones.get(habito.id) ?? [])].sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio)),
        pausas: suyas,
        programada: habito.pausado ? null : pausaProgramada(suyas, hoy),
        registros: dias.get(habito.id) ?? new Map(),
        hoy,
      }
      const periodos = periodosCerrados(ctx, desde)
      return {
        ...ctx,
        periodos,
        pct: cifraDelRango(ctx, periodos),
        racha: rachas(periodos),
        dias: diasVidaEfectivos(ctx),
        hoyEstado: estadoHoy(ctx),
        actual: periodoActual(ctx),
        critico: esCritico(ctx),
      }
    })
}

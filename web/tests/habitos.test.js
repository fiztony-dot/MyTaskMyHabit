import test from 'node:test'
import assert from 'node:assert/strict'
import * as c from '../src/lib/habitos/calculo.js'
import * as f from '../src/lib/habitos/fechas.js'
import { ampliar, descargarTodo } from '../src/lib/habitos/carga.js'
import * as t from '../src/lib/habitos/textos.js'
import * as e from '../src/lib/habitos/estadisticas.js'
import * as p from '../src/lib/habitos/porHabito.js'
import * as x from '../src/lib/habitos/ejes.js'

const habito = (extra = {}) => ({
  id: 1, nombre: 'Lectura', fecha_inicio: '2026-09-01', frecuencia: 'DIARIA', tipo_objetivo: 'FRECUENCIA',
  tipo_medicion: 'BINARIO', veces_por_dia: 1, objetivo_valor: null, objetivo_porcentaje_dias: null,
  dias_semana: null, limite_maximo: null, tramos_limite: null, dificultad: 3, pausado: false, ...extra,
})
const hecho = (fecha, extra = {}) => [fecha, { fecha, completado: true, valor_progreso: 1, valor_decimal: 0, ...extra }]
const cantidad = (fecha, n) => hecho(fecha, { valor_progreso: n, completado: false })
const ctx = (h, registros = [], hoy = '2026-09-12', extra = {}) =>
  ({ habito: h, versiones: [], pausas: [], registros: new Map(registros), hoy, ...extra })
const critico = (h, registros, hoy = '2026-09-12') => c.esCritico(ctx(h, registros, hoy))

// ── Casos de HabitoAlertaEvaluadorTest ──────────────────────────────────────

test('semanal en riesgo cuando no quedan días suficientes', () => {
  const h = habito({ frecuencia: 'SEMANAL', veces_por_dia: 5 })
  assert.equal(critico(h, ['2026-09-08', '2026-09-09', '2026-09-10'].map((d) => hecho(d))), true)
})

test('semanal con margen no es crítico', () => {
  assert.equal(critico(habito({ frecuencia: 'SEMANAL', veces_por_dia: 3 }), [], '2026-09-08'), false)
})

test('mensual en riesgo; el límite máximo y los diarios no aplican', () => {
  const h = habito({ frecuencia: 'MENSUAL', veces_por_dia: 5 })
  const tres = ['2026-09-01', '2026-09-02', '2026-09-03'].map((d) => hecho(d))
  assert.equal(critico(h, tres, '2026-09-29'), true)
  assert.equal(critico({ ...h, tipo_objetivo: 'LIMITE_MAXIMO' }, tres, '2026-09-29'), false)
  assert.equal(critico(habito(), [], '2026-09-12'), false)
})

test('pausado o cumplido hoy nunca es crítico', () => {
  for (const frecuencia of ['SEMANAL', 'MENSUAL']) {
    const h = habito({ frecuencia, veces_por_dia: 7 })
    assert.equal(critico({ ...h, pausado: true }, [], '2026-09-30'), false)
    assert.equal(critico(h, [hecho('2026-09-30')], '2026-09-30'), false)
  }
})

test('los días no aplicables no cuentan como restantes', () => {
  const h = habito({ frecuencia: 'SEMANAL', veces_por_dia: 3, dias_semana: '1,2,3,4,5' })
  const dos = [hecho('2026-09-07'), hecho('2026-09-08')]
  assert.equal(critico(h, dos, '2026-09-11'), true)
  assert.equal(critico(h, dos, '2026-09-12'), false) // sábado: no aplica
})

test('cuantitativo semanal y mensual: suma cantidades y solo es crítico el último día', () => {
  const semanal = habito({ frecuencia: 'SEMANAL', tipo_objetivo: 'CUANTITATIVO', objetivo_valor: 20 })
  const s = [cantidad('2026-09-08', 5), cantidad('2026-09-09', 5), cantidad('2026-09-06', 50)]
  assert.equal(critico(semanal, s, '2026-09-12'), false)
  assert.equal(critico(semanal, s, '2026-09-13'), true)
  assert.equal(critico(semanal, [...s, cantidad('2026-09-13', 10)], '2026-09-13'), false)
  const mensual = { ...semanal, frecuencia: 'MENSUAL', objetivo_valor: 100 }
  const m = [cantidad('2026-09-01', 60), cantidad('2026-08-31', 90)]
  assert.equal(critico(mensual, m, '2026-09-29'), false)
  assert.equal(critico(mensual, m, '2026-09-30'), true)
})

// ── Reglas del histórico ────────────────────────────────────────────────────

test('diario: solo días cerrados, desde la creación, y rachas', () => {
  const h = habito({ fecha_inicio: '2026-09-07' })
  const x = ctx(h, ['2026-09-07', '2026-09-08', '2026-09-10', '2026-09-11', '2026-09-12'].map((d) => hecho(d)))
  const p = c.periodosCerrados(x)
  assert.equal(p.length, 5) // del 7 al 11; hoy no cuenta
  assert.equal(c.porcentaje(h, p), Math.fround(0.8))
  assert.deepEqual(c.rachas(p), { actual: 2, mejor: 2 })
  assert.equal(c.estadoDia(x, '2026-09-06'), 'fuera')
  assert.equal(c.estadoDia(x, '2026-09-09'), 'noCumplido')
})

test('la semana empieza el lunes y la semana en curso no cuenta', () => {
  assert.equal(f.lunes('2026-09-13'), '2026-09-07')
  assert.equal(f.lunes('2026-09-14'), '2026-09-14')
  const h = habito({ frecuencia: 'SEMANAL', veces_por_dia: 2, fecha_inicio: '2026-08-31' })
  const p = c.periodosCerrados(ctx(h, [hecho('2026-08-31'), hecho('2026-09-06'), hecho('2026-09-07')]))
  assert.deepEqual(p.map((x) => [x.inicio, x.progreso, x.cumplido]), [['2026-08-31', 2, true]])
})

test('proporcional: media de los porcentajes, con y sin tope', () => {
  const h = habito({ tipo_objetivo: 'CUANTITATIVO', objetivo_valor: 10, tipo_medicion: 'PROPORCIONAL_CON_TOPE', fecha_inicio: '2026-09-10' })
  const registros = [cantidad('2026-09-10', 5), cantidad('2026-09-11', 30)]
  assert.equal(c.porcentaje(h, c.periodosCerrados(ctx(h, registros))), Math.fround(0.75))
  const sinTope = { ...h, tipo_medicion: 'PROPORCIONAL_SIN_TOPE' }
  assert.equal(c.porcentaje(sinTope, c.periodosCerrados(ctx(sinTope, registros))), 1) // 175 % topado a 100
})

test('redondeo de Kotlin: la mitad va al par', () => {
  assert.deepEqual([0.5, 1.5, 2.5, 62.5, 63.5].map(c.redondear), [0, 2, 2, 62, 64])
})

test('las pausas son [inicio, fin) y no cuentan', () => {
  const h = habito({ fecha_inicio: '2026-09-07' })
  const x = ctx(h, [hecho('2026-09-07'), hecho('2026-09-10'), hecho('2026-09-11')], '2026-09-12',
    { pausas: [{ fecha_inicio: '2026-09-08', fecha_fin: '2026-09-10' }] })
  const p = c.periodosCerrados(x)
  assert.equal(p.length, 3)
  assert.deepEqual(c.rachas(p), { actual: 3, mejor: 3 })
  assert.equal(c.estadoDia(x, '2026-09-09'), 'pausa')
  assert.equal(c.estadoDia(x, '2026-09-10'), 'cumplido')
})

test('días de la semana: los no aplicables no cuentan en diarios', () => {
  const h = habito({ dias_semana: '1,3,5', fecha_inicio: '2026-09-07' })
  assert.equal(c.periodosCerrados(ctx(h)).length, 3)
  assert.equal(c.estadoDia(ctx(h), '2026-09-08'), 'fuera')
})

test('límite máximo: sin registro cumple, pero no antes de la creación', () => {
  const h = habito({ tipo_objetivo: 'LIMITE_MAXIMO', limite_maximo: 2, fecha_inicio: '2026-09-09', tipo_medicion: 'PROPORCIONAL_CON_TOPE' })
  const x = ctx(h, [hecho('2026-09-10', { valor_decimal: 3 }), hecho('2026-09-11', { valor_decimal: 1 })])
  const p = c.periodosCerrados(x)
  assert.deepEqual(p.map((y) => y.cumplido), [true, false, true])
  assert.equal(c.estadoDia(x, '2026-09-08'), 'fuera')
  assert.equal(c.estadoDia(x, '2026-09-09'), 'sinRegistroCumplido')
  assert.equal(c.estadoDia(x, '2026-09-11'), 'cumplido')
})

test('límite máximo: tramos y prorrateo del primer mes', () => {
  const tramos = [{ desde: 0, hasta: 2, porcentaje: 100 }, { desde: 2, hasta: 4, porcentaje: 50 }, { desde: 4, hasta: null, porcentaje: 0 }]
  assert.deepEqual([0, 2, 3, 4, 5].map((v) => c.porcentajeLimite(v, 2, tramos)), [100, 100, 50, 50, 0])
  const h = habito({ tipo_objetivo: 'LIMITE_MAXIMO', frecuencia: 'MENSUAL', limite_maximo: 30, fecha_inicio: '2026-09-16' })
  assert.equal(c.periodosCerrados(ctx(h, [], '2026-10-05'))[0].objetivo, 15)
})

test('mensual con porcentaje de días: ceil sobre los días activos', () => {
  const h = habito({ frecuencia: 'MENSUAL', objetivo_porcentaje_dias: 60, fecha_inicio: '2026-09-01' })
  assert.equal(c.periodosCerrados(ctx(h, [], '2026-10-05'))[0].objetivo, 18)
  assert.equal(c.periodoActual(ctx(h, [], '2026-10-05')).objetivo, 19)
})

test('cada periodo usa su versión; sin versiones, las cifras actuales', () => {
  const h = habito({ tipo_objetivo: 'CUANTITATIVO', objetivo_valor: 10, fecha_inicio: '2026-09-09' })
  const registros = [cantidad('2026-09-09', 5), cantidad('2026-09-10', 5), cantidad('2026-09-11', 5)]
  const versiones = [{ ...h, objetivo_valor: 5, fecha_inicio: '2026-09-01' }, { ...h, fecha_inicio: '2026-09-11' }]
  const p = c.periodosCerrados(ctx(h, registros, '2026-09-12', { versiones }))
  assert.deepEqual(p.map((x) => x.cumplido), [true, true, false])
  assert.deepEqual(c.periodosCerrados(ctx(h, registros)).map((x) => x.cumplido), [false, false, false])
})

test('el rango limita los periodos, enteros', () => {
  const h = habito({ frecuencia: 'SEMANAL', fecha_inicio: '2026-08-03' })
  assert.equal(c.periodosCerrados(ctx(h), '2026-09-02')[0].inicio, '2026-08-31')
  assert.equal(c.inicioRango('30d', '2026-09-30', []), '2026-09-01')
  assert.equal(c.inicioRango('12m', '2026-09-12', []), '2025-09-13')
  assert.equal(c.inicioDescarga('2026-09-02'), '2026-08-31')
})

test('% general: peso por vida y dificultad; los pausados decaen', () => {
  const a = { habito: habito({ dificultad: 1 }), pct: 1, dias: 10 }
  const b = { habito: habito({ dificultad: 1, pausado: true, fecha_inicio_pausa: '2026-06-14' }), pct: 0, dias: 10 }
  assert.equal(c.porcentajeGeneral([a, b], '2026-09-12'), Math.fround(10 / 15))
})

// ── Estado de hoy ───────────────────────────────────────────────────────────

const dato = (h, registros = [], hoy = '2026-09-12', extra = {}) => {
  const x = ctx(h, registros, hoy, extra)
  return { ...x, hoyEstado: c.estadoHoy(x), actual: c.periodoActual(x) }
}
const ingles = habito({ frecuencia: 'SEMANAL', tipo_objetivo: 'CUANTITATIVO', objetivo_valor: 100, unidad: 'min' })

test('semanal por cantidad con registro hoy y objetivo sin cumplir: hecho hoy', () => {
  const d = dato(ingles, [cantidad('2026-09-10', 25), cantidad('2026-09-12', 15)])
  assert.equal(d.hoyEstado, 'cumplido')
  assert.equal(t.textoHoy(d), 'Hecho hoy · 15 min')
  assert.equal(t.textoProgreso(d), '40/100 min esta semana')
  assert.equal(t.textoObjetivoCumplido(d), null)
  assert.deepEqual(c.semanaActual(d).map((x) => x.estado),
    ['sinActividad', 'sinActividad', 'sinActividad', 'cumplido', 'sinActividad', 'cumplido', 'fuera'])
})

test('semanal por cantidad sin registro hoy', () => {
  const d = dato(ingles, [cantidad('2026-09-10', 25), cantidad('2026-09-12', 0)])
  assert.equal(d.hoyEstado, 'pendiente')
  assert.equal(t.textoHoy(d), 'Sin registro hoy')
})

test('objetivo semanal ya cumplido: se indica aparte del estado de hoy', () => {
  const d = dato(ingles, [cantidad('2026-09-10', 120)])
  assert.equal(t.textoHoy(d), 'Sin registro hoy')
  assert.equal(t.textoObjetivoCumplido(d), 'Objetivo semanal cumplido')
})

test('mensual por veces', () => {
  const h = habito({ frecuencia: 'MENSUAL', veces_por_dia: 2 })
  const d = dato(h, [hecho('2026-09-03'), hecho('2026-09-12')])
  assert.equal(t.textoHoy(d), 'Hecho hoy')
  assert.equal(t.textoProgreso(d), '2/2 días este mes')
  assert.equal(t.textoObjetivoCumplido(d), 'Objetivo mensual cumplido')
  assert.equal(c.estadoDia(d, '2026-09-02'), 'sinActividad')
  assert.deepEqual(t.leyendaDe(h), ['cumplido', 'sinActividad', 'pendiente', 'pausa', 'fuera'])
})

test('diario sin cambios: pendiente hoy y rojo en los días pasados', () => {
  const d = dato(habito())
  assert.equal(t.textoHoy(d), 'Pendiente hoy')
  assert.equal(c.estadoDia(d, '2026-09-11'), 'noCumplido')
  assert.equal(t.textoObjetivoCumplido(d), null)
})

test('límite máximo y pausa', () => {
  const h = habito({ tipo_objetivo: 'LIMITE_MAXIMO', limite_maximo: 2, unidad: 'UBE' })
  assert.equal(t.textoHoy(dato(h)), 'Cumplido sin registro')
  assert.equal(t.textoHoy(dato(h, [hecho('2026-09-12', { valor_decimal: 3 })])), 'Límite superado · 3 UBE')
  assert.equal(t.textoHoy(dato({ ...ingles, pausado: true }, [cantidad('2026-09-12', 15)])), 'En pausa')
})

// ── Carga ───────────────────────────────────────────────────────────────────

test('sigue la paginación y al ampliar solo pide lo que falta', async () => {
  const peticiones = []
  const pedir = async (q) => {
    peticiones.push(q)
    const n = q.pagina < 3 ? 500 : 7
    return { data: Array.from({ length: n }, () => q.tipo), hayMas: q.pagina < 3 }
  }
  assert.equal((await descargarTodo(pedir, 'a', 'b', 'registros')).length, 1007)
  peticiones.length = 0
  const dia = (d) => f.sumarDias(d, -1)
  const primero = await ampliar(pedir, null, '2026-06-01', '2026-09-12', dia)
  assert.equal(await ampliar(pedir, primero, '2026-07-01', '2026-09-12', dia), primero)
  peticiones.length = 0
  const segundo = await ampliar(pedir, primero, '2026-01-01', '2026-09-12', dia)
  assert.ok(peticiones.every((q) => q.desde === '2026-01-01' && q.hasta === '2026-05-31'))
  assert.equal(segundo.registros.length, 2014)
})

test('segunda línea de la tarjeta: fuera en diarios, recuento en tareas', () => {
  assert.equal(t.lineaTarjeta(dato(habito())), null)
  assert.equal(t.lineaTarjeta(dato(ingles, [cantidad('2026-09-12', 15)])), t.textoProgreso(dato(ingles, [cantidad('2026-09-12', 15)])))
  const d = dato(habito({ es_compuesto_por_tareas: true }), [hecho('2026-09-12', { completado: false, valor_progreso: 1 })])
  assert.equal(t.textoHoy(d), 'Parcial hoy')
  assert.equal(t.lineaTarjeta(d, 3), '1 de 3 tareas hoy')
})

test('texto de una casilla de la mini-semana', () => {
  const d = dato(ingles, [cantidad('2026-09-09', 5)])
  assert.match(t.textoDia(d, '2026-09-09', 'cumplido'), /9 sept? · Hecho · 5/)
})

// ── Estadísticas ────────────────────────────────────────────────────────────

const dias = (desde, hasta) => f.rango(desde, hasta).map((d) => hecho(d))
const completo = (h, registros = [], hoy = '2026-09-12', pausas = []) => {
  const x = ctx(h, registros, hoy, { pausas })
  const periodos = c.periodosCerrados(x)
  return { ...x, periodos, pct: c.porcentaje(h, periodos), dias: c.diasVidaEfectivos(x) }
}
const pausa = (fecha_inicio, fecha_fin) => ({ fecha_inicio, fecha_fin })

test('mapa de calor: alta a mitad del rango, pausas y sin hábitos semanales', () => {
  const datos = [
    completo(habito(), dias('2026-09-01', '2026-09-12'), '2026-09-12', [pausa('2026-09-03', '2026-09-04')]),
    completo(habito({ id: 2, fecha_inicio: '2026-09-03' })),
    completo(habito({ id: 3, frecuencia: 'SEMANAL' }), dias('2026-09-01', '2026-09-12')),
  ]
  const mapa = e.mapaCalor(datos, '2026-08-31', '2026-09-12')
  const de = (fecha) => mapa.find((d) => d.fecha === fecha)
  assert.deepEqual([de('2026-08-31').total, de('2026-08-31').nivel], [0, null])
  assert.deepEqual([de('2026-09-02').hechos, de('2026-09-02').total, de('2026-09-02').nivel], [1, 1, 4])
  assert.deepEqual([de('2026-09-03').hechos, de('2026-09-03').total, de('2026-09-03').nivel], [0, 1, 0])
  assert.deepEqual([de('2026-09-04').hechos, de('2026-09-04').total, de('2026-09-04').nivel], [1, 2, 2])
  assert.equal(de('2026-09-12').enCurso, true)
})

test('categorías: ponderadas como el global y por mes', () => {
  const datos = [
    completo(habito({ categoria_id: 7, dificultad: 4 }), dias('2026-09-01', '2026-09-11')),
    completo(habito({ id: 2, categoria_id: 7, dificultad: 1 })),
  ]
  const [cat] = e.porCategoria(datos, [{ id: 7, nombre: 'Salud' }], '2026-09-01', '2026-09-12')
  assert.equal(cat.pct, c.porcentajeGeneral(datos, '2026-09-12'))
  assert.equal(cat.meses.length, 1)
  assert.equal(Math.round(cat.meses[0].valor * 100), 80)
  assert.equal(cat.meses[0].enCurso, true)
})

test('el global de Estadísticas coincide con el de Hoy para el mismo rango', () => {
  const defs = {
    categorias: [{ id: 7, nombre: 'Salud' }], versiones: [], pausas: [], tareas: [],
    habitos: [1, 2, 3].map((id) => habito({
      id, categoria_id: 7, dificultad: id, orden: id, frecuencia: ['DIARIA', 'SEMANAL', 'MENSUAL'][id - 1],
      fecha_inicio: '2026-01-01',
    })),
  }
  const registros = f.rango('2026-01-01', '2026-09-12').flatMap((d, i) => [1, 2, 3]
    .filter((id) => i % (id + 1)).map((id) => ({ habito_id: id, fecha: d, completado: true })))
  for (const desde of ['2026-08-14', '2026-06-15', '2026-01-01']) {
    const datos = c.analizar(defs, registros, desde, '2026-09-12')
    const [cat] = e.porCategoria(datos, defs.categorias, desde, '2026-09-12')
    assert.equal(cat.pct, c.porcentajeGeneral(datos, '2026-09-12'))
  }
})

test('ranking: orden, filtro y sin datos al final', () => {
  const datos = [
    completo(habito({ nombre: 'A', categoria_id: 1 })),
    completo(habito({ id: 2, nombre: 'B', categoria_id: 2 }), dias('2026-09-01', '2026-09-11')),
    completo(habito({ id: 3, nombre: 'C', categoria_id: 1, fecha_inicio: '2026-09-12' })),
  ]
  assert.deepEqual(e.ranking(datos).map((x) => x.nombre), ['B', 'A', 'C'])
  assert.deepEqual(e.ranking(datos, 1).map((x) => [x.nombre, x.sinDatos]), [['A', false], ['C', true]])
})

test('tendencia: umbral de 5 puntos y datos insuficientes', () => {
  const hoy = '2026-09-12'
  const { reciente, anterior } = e.ventanasTendencia(hoy)
  assert.deepEqual([reciente, anterior], [['2026-08-13', '2026-09-11'], ['2026-05-15', '2026-08-12']])
  const de = (fallosRecientes, fallosAntes, extra = {}) => {
    const h = habito({ fecha_inicio: '2026-05-01', ...extra })
    const registros = [...dias(f.sumarDias(reciente[0], fallosRecientes), reciente[1]), ...dias(f.sumarDias(anterior[0], fallosAntes), anterior[1])]
    return e.tendencia([completo(h, registros, hoy)], hoy)[0]
  }
  assert.deepEqual([de(0, 9).sentido, de(0, 9).puntos], ['sube', 10])
  assert.equal(de(3, 0).sentido, 'baja')
  assert.equal(de(1, 0).sentido, 'igual')
  assert.equal(de(0, 0, { fecha_inicio: '2026-08-05' }).sentido, 'sinDatos')
})

test('comparativa semanal: periodo en curso hasta ayer y mismo día anterior', () => {
  const hoy = '2026-09-10' // jueves
  const datos = [
    completo(habito(), [...dias('2026-08-31', '2026-09-02'), ...dias('2026-09-07', '2026-09-10')], hoy),
    completo(habito({ id: 2, frecuencia: 'SEMANAL', veces_por_dia: 4 }), [...dias('2026-09-07', '2026-09-08'), ...dias('2026-09-03', '2026-09-06')], hoy),
    completo(habito({ id: 3, frecuencia: 'MENSUAL' }), [], hoy),
  ]
  const { actual, anterior } = e.comparativa(datos, hoy, 'semana')
  assert.deepEqual([actual.desde, actual.hasta, anterior.desde, anterior.hasta], ['2026-09-07', '2026-09-09', '2026-08-31', '2026-09-02'])
  // El mensual no entra; la semana anterior solo cuenta hasta el miércoles
  assert.deepEqual([actual.cumplidos, actual.total, anterior.cumplidos, anterior.total], [1, 2, 1, 2])
  assert.equal(Math.round(actual.pct * 100), 80) // ponderado por antigüedad: 9 y 6 días
  assert.equal(e.comparativa(datos, '2026-09-07', 'semana'), null)
})

test('comparativa mensual: mensuales por avance y meses de distinta longitud', () => {
  const h = habito({ frecuencia: 'MENSUAL', veces_por_dia: 4, fecha_inicio: '2026-01-01' })
  const datos = [completo(h, [...dias('2026-03-01', '2026-03-02'), ...dias('2026-02-01', '2026-02-04')], '2026-03-31')]
  const { actual, anterior } = e.comparativa(datos, '2026-03-31', 'mes')
  assert.deepEqual([actual.hasta, anterior.hasta], ['2026-03-30', '2026-02-28'])
  assert.deepEqual([actual.pct, actual.cumplidos, anterior.pct, anterior.cumplidos], [0.5, 0, 1, 1])
})

test('pausas: días y número dentro del rango, y desde cuándo', () => {
  const datos = [
    completo(habito({ pausado: true }), [], '2026-09-12', [pausa('2026-09-02', '2026-09-04'), pausa('2026-09-10', null)]),
    completo(habito({ id: 2 })),
  ]
  assert.deepEqual(e.resumenPausas(datos, '2026-09-03', '2026-09-12'),
    [{ id: 1, nombre: 'Lectura', dias: 4, pausas: 2, desdeCuando: '2026-09-10', enPausa: true }])
})

// ── Por hábito ──────────────────────────────────────────────────────────────

const analizado = (h, registros = [], desde = '2026-09-01', hoy = '2026-09-12', extra = {}) => c.analizar(
  { habitos: [h], versiones: [], pausas: [], tareas: [], categorias: [], ...extra },
  registros.map(([, r]) => ({ habito_id: h.id, ...r })), desde, hoy)[0]

test('cifras por cantidad: total, media, mejor, peor y días con registro', () => {
  const h = habito({ frecuencia: 'SEMANAL', tipo_objetivo: 'CUANTITATIVO', objetivo_valor: 100 })
  const d = analizado(h, [cantidad('2026-09-01', 30), cantidad('2026-09-02', 20), cantidad('2026-09-08', 10), cantidad('2026-09-12', 5)])
  const cf = p.cifrasDeHabito(d, '2026-09-01', '2026-09-12')
  assert.deepEqual([cf.tipo, cf.periodo, cf.periodos, cf.total, cf.media, cf.diasConRegistro], ['cantidad', 'semana', 1, 65, 50, 4])
  assert.deepEqual([cf.maximo.progreso, cf.peor.progreso, cf.maximo.inicio], [50, 50, '2026-09-01'])
})

test('cifras de sí/no: días y semanas completas; de veces: faltantes sin restar excesos', () => {
  const diario = analizado(habito(), dias('2026-09-01', '2026-09-06'))
  const a = p.cifrasDeHabito(diario, '2026-09-01', '2026-09-12')
  // Días cerrados 1–11; semanas terminadas: solo la del 31 ago
  assert.deepEqual([a.hechas, a.falladas, a.cumplidos, a.periodos, a.porcentaje], [6, 5, 1, 1, 1])
  const veces = habito({ frecuencia: 'SEMANAL', veces_por_dia: 3, fecha_inicio: '2026-08-24' })
  const b = p.cifrasDeHabito(analizado(veces, [...dias('2026-08-24', '2026-08-28'), ...dias('2026-09-01', '2026-09-01')], '2026-08-24'), '2026-08-24', '2026-09-12')
  assert.deepEqual([b.hechas, b.falladas, b.cumplidos, b.periodos], [6, 2, 1, 2])
})

test('límite máximo: media y máximo por periodo y periodos superados', () => {
  const h = habito({ frecuencia: 'MENSUAL', tipo_objetivo: 'LIMITE_MAXIMO', limite_maximo: 10, fecha_inicio: '2026-07-01' })
  const d = analizado(h, [hecho('2026-07-05', { valor_decimal: 14 }), hecho('2026-08-05', { valor_decimal: 6 })], '2026-07-01')
  const cf = p.cifrasDeHabito(d, '2026-07-01', '2026-09-12')
  assert.deepEqual([cf.periodos, cf.media, cf.maximo.progreso, cf.superados], [2, 10, 14, 1])
})

test('comparativa del hábito: periodo en curso hasta ayer y mismo día anterior', () => {
  const h = habito({ frecuencia: 'SEMANAL', tipo_objetivo: 'CUANTITATIVO', objetivo_valor: 100, fecha_inicio: '2026-08-01' })
  const d = analizado(h, [cantidad('2026-09-07', 40), cantidad('2026-09-10', 99), cantidad('2026-08-31', 20), cantidad('2026-09-04', 80)], '2026-08-01', '2026-09-10')
  const { actual, anterior } = p.comparativaDeHabito(d, '2026-09-10')
  assert.deepEqual([actual.hasta, anterior.hasta, actual.registrado, anterior.registrado], ['2026-09-09', '2026-09-02', 40, 20])
  assert.deepEqual([actual.pct, anterior.pct].map((v) => Math.round(v * 100)), [40, 20])
})

test('tendencia del hábito con datos insuficientes', () => {
  assert.equal(p.tendenciaDeHabito(analizado(habito()), '2026-09-12').sentido, 'sinDatos')
})

test('mapa del hábito: creado a mitad del rango, pausas y hoy en curso', () => {
  const h = habito({ fecha_inicio: '2026-09-05' })
  const d = analizado(h, dias('2026-09-12', '2026-09-12'), '2026-09-01', '2026-09-12', { pausas: [{ habito_id: 1, ...pausa('2026-09-07', '2026-09-09') }] })
  const estados = p.mapaHabito(d, '2026-09-03', '2026-09-12').map((m) => m.estado)
  assert.deepEqual(estados, ['fuera', 'fuera', 'noCumplido', 'noCumplido', 'pausa', 'pausa', 'noCumplido', 'noCumplido', 'noCumplido', 'enCurso'])
})

test('etiquetas de mes del mapa: posición de cada bloque y año en enero', () => {
  const bloques = x.bloquesMeses(f.rango('2025-12-29', '2026-02-03'))
  assert.deepEqual(bloques.map((b) => [b.texto, b.inicio, b.columnas]), [['dic 25', 0, 1], ['ene 26', 1, 5], ['feb', 6, 2]])
  assert.deepEqual([bloques[1].celdas[0].col, bloques[1].celdas[0].fila], [0, 3])
})

test('etiquetas de las barras mensuales según el ancho', () => {
  const meses = ['2025-12-01', '2026-01-01', '2026-02-01']
  assert.deepEqual(x.etiquetasMensuales(meses, 40).map((e) => e.arriba), ['dic 25', 'ene 26', 'feb'])
  assert.deepEqual(x.etiquetasMensuales(meses, 16).map((e) => [e.arriba, e.abajo]), [['D', '25'], ['E', '26'], ['F', '']])
})

test('historial: sin versión inicial y pausas con sus días', () => {
  const base = { habito: habito(), pausas: [pausa('2026-09-02', '2026-09-05'), pausa('2026-09-10', null)] }
  const sin = p.historialDeHabito({ ...base, versiones: [] }, '2026-09-12')
  assert.equal(sin.sinInicial, 'actual')
  assert.deepEqual(sin.pausas, [{ inicio: '2026-09-10', fin: null, dias: 3 }, { inicio: '2026-09-02', fin: '2026-09-04', dias: 3 }])
  const v = (fecha_inicio) => ({ fecha_inicio })
  assert.equal(p.historialDeHabito({ ...base, versiones: [v('2026-09-04')] }, '2026-09-12').sinInicial, 'antigua')
  const con = p.historialDeHabito({ ...base, versiones: [v('2026-09-01'), v('2026-09-08')] }, '2026-09-12')
  assert.deepEqual([con.sinInicial, con.versiones.map((z) => z.fecha_inicio)], [null, ['2026-09-08', '2026-09-01']])
})

test('el cumplimiento del hábito coincide con la tarjeta en los cuatro rangos', () => {
  const h = habito({ frecuencia: 'SEMANAL', veces_por_dia: 3, fecha_inicio: '2025-03-01' })
  const registros = f.rango('2025-03-01', '2026-09-12').filter((_, i) => i % 3 === 0 || i % 11 === 0).map((d) => hecho(d))
  for (const clave of ['30d', '90d', '12m', 'todo']) {
    const d = analizado(h, registros, c.inicioRango(clave, '2026-09-12', [h]))
    // La pestaña usa el mismo dato que la tarjeta: ni las cifras ni la evolución lo recalculan
    assert.equal(d.pct, c.porcentaje(h, p.periodosDeHabito(d, c.inicioRango(clave, '2026-09-12', [h]))))
  }
})

test('comparativa: un límite con tramos de premio no pasa del 100 %', () => {
  const h = habito({ frecuencia: 'MENSUAL', tipo_objetivo: 'LIMITE_MAXIMO', limite_maximo: 60, tramos_limite: [{ desde: 0, hasta: 60, porcentaje: 120 }], fecha_inicio: '2026-07-01' })
  const d = analizado(h, [hecho('2026-09-03', { valor_decimal: 5 })])
  assert.equal(p.comparativaDeHabito(d, '2026-09-12').actual.pct, 1)
})

// ── Periodos de los extremos del rango (H6c) ────────────────────────────────

const enMinutos = habito({ frecuencia: 'SEMANAL', tipo_objetivo: 'CUANTITATIVO', objetivo_valor: 100, fecha_inicio: '2026-08-01' })

test('la semana parcial del inicio no entra en media, mejor ni peor', () => {
  // El rango empieza el sábado 29 ago: la semana del 24 queda fuera
  const d = analizado(enMinutos, [cantidad('2026-08-24', 4), cantidad('2026-09-01', 50), cantidad('2026-09-08', 90)], '2026-08-29')
  const cf = p.cifrasDeHabito(d, '2026-08-29', '2026-09-12')
  assert.deepEqual([cf.periodos, cf.media, cf.peor.progreso, cf.maximo.progreso], [1, 50, 50, 50])
  // El cumplimiento sigue contando esa semana
  assert.deepEqual(d.periodos.map((z) => z.progreso), [4, 50])
})

test('el mes sin terminar del final del rango no entra', () => {
  const h = habito({ frecuencia: 'MENSUAL', tipo_objetivo: 'CUANTITATIVO', objetivo_valor: 100, fecha_inicio: '2026-07-01' })
  const d = analizado(h, [cantidad('2026-07-05', 80), cantidad('2026-08-05', 60), cantidad('2026-09-05', 1)], '2026-07-01')
  const cf = p.cifrasDeHabito(d, '2026-07-01', '2026-09-12')
  assert.deepEqual([cf.periodos, cf.media, cf.peor.progreso], [2, 70, 60])
})

test('un rango que empieza en lunes cuenta esa semana', () => {
  const d = analizado(enMinutos, [cantidad('2026-08-24', 4), cantidad('2026-08-31', 50)], '2026-08-24')
  const cf = p.cifrasDeHabito(d, '2026-08-24', '2026-09-07')
  assert.deepEqual([cf.periodos, cf.peor.progreso, cf.media], [2, 4, 27])
})

test('sin ningún periodo completo no hay cifras, ni siquiera un 0', () => {
  const d = analizado(enMinutos, [cantidad('2026-09-01', 50)], '2026-09-03')
  const cf = p.cifrasDeHabito(d, '2026-09-03', '2026-09-12')
  assert.deepEqual([cf.periodos, cf.media, cf.maximo, cf.peor], [0, null, null, null])
  const veces = habito({ frecuencia: 'SEMANAL', veces_por_dia: 3, fecha_inicio: '2026-08-01' })
  const v = p.cifrasDeHabito(analizado(veces, [], '2026-09-03'), '2026-09-03', '2026-09-12')
  assert.deepEqual([v.hechas, v.falladas, v.porcentaje], [null, null, null])
})

test('evolución de un diario: la primera semana solo suma días del rango', () => {
  const d = analizado(habito({ fecha_inicio: '2026-08-01' }), dias('2026-08-31', '2026-09-02'), '2026-09-02')
  assert.deepEqual(p.periodosDeHabito(d, '2026-09-02').map((z) => [z.inicio, z.progreso, z.objetivo]), [['2026-08-31', 1, 5]])
  assert.equal(p.periodosCompletos(d, '2026-09-02').length, 0)
})

test('aviso de extremos parciales', () => {
  const nota = (claves, por) => p.notaExtremos(claves, por, '2026-08-29', '2026-09-12', '2026-08-01')
  assert.equal(nota(['2026-08-24', '2026-08-31'], 'semana'), 'La primera semana del rango es parcial.')
  assert.equal(nota(['2026-08-01', '2026-09-01'], 'mes'), 'El primer y el último mes del rango son parciales.')
  assert.equal(nota(['2026-08-31'], 'semana'), null)
})


// Enlaces a la pestaña de un hábito (H6d)
import * as u from '../src/lib/habitos/enlaces.js'
import * as pn from '../src/lib/habitos/panel.js'
import * as det from '../src/lib/habitos/detalleCalculo.js'

test('la dirección de un hábito conserva el rango', () => {
  assert.equal(u.urlHabito(7, '90d'), '/habitos?pestana=habito&habito=7&rango=90d')
  assert.equal(u.urlHabito(7, 'todo'), '/habitos?pestana=habito&habito=7&rango=todo')
  assert.equal(u.urlHabito(7, '12m'), '/habitos?pestana=habito&habito=7')
  assert.equal(u.urlPanel({ pestana: 'resumen' }), '/habitos')
  assert.equal(u.urlPanel({ pestana: 'habitos', categoria: 3, rango: '30d' }), '/habitos?pestana=habitos&categoria=3&rango=30d')
})

test('el hábito y el rango se leen de la dirección', () => {
  const lista = [{ habito: { id: 1 } }, { habito: { id: 7 } }]
  const params = new URLSearchParams(u.urlHabito(7, '30d').split('?')[1])
  assert.deepEqual(u.habitoDeDireccion(params.get('habito'), lista, lista[0]), { elegido: lista[1], noExiste: false })
  assert.equal(u.leerRango(params), '30d')
  assert.equal(u.leerRango(new URLSearchParams('rango=ayer')), '12m')
})

test('un hábito que no existe selecciona el primero y lo señala', () => {
  const lista = [{ habito: { id: 1 } }, { habito: { id: 7 } }]
  assert.deepEqual(u.habitoDeDireccion('999', lista, lista[0]), { elegido: lista[0], noExiste: true })
  assert.deepEqual(u.habitoDeDireccion(null, lista, lista[0]), { elegido: lista[0], noExiste: false })
  // Sin hábitos cargados todavía no hay nada que avisar
  assert.deepEqual(u.habitoDeDireccion('7', [], undefined), { elegido: undefined, noExiste: false })
})

// Cumplimiento por tarea y valores diarios en «Por hábito» (H6e)
const registroTarea = (tareaId, fecha, completada) => ({ tarea_id: tareaId, fecha, completada })

test('el cumplimiento por tarea da lo mismo que el detalle antiguo', () => {
  const h = habito({ fecha_inicio: '2026-09-05' })
  const d = ctx(h)
  const tareas = [{ id: 1, habito_id: 1, nombre: 'Agua' }, { id: 2, habito_id: 1, nombre: 'Sal' }, { id: 3, habito_id: 9, nombre: 'Otra' }]
  const registros = [
    registroTarea(1, '2026-09-04', true), // antes de que empiece el hábito
    registroTarea(1, '2026-09-06', true), registroTarea(1, '2026-09-07', false), registroTarea(1, '2026-09-12', true),
    registroTarea(3, '2026-09-06', true),
  ]
  const antiguo = c.cumplimientoTareas(tareas.filter((t) => t.habito_id === 1), registros, '2026-09-05', d.hoy)
  const nuevo = p.tareasDeHabito(d, tareas, registros, '2026-09-01')
  assert.deepEqual(nuevo, antiguo)
  assert.deepEqual(nuevo, [{ id: 1, nombre: 'Agua', dias: 3, hechos: 2 }, { id: 2, nombre: 'Sal', dias: 0, hechos: 0 }])
})

test('valores diarios: día sin registro, con registro y hábito creado a mitad del rango', () => {
  const h = habito({ tipo_objetivo: 'CUANTITATIVO', objetivo_valor: 20, fecha_inicio: '2026-09-10' })
  const serie = p.valoresDiarios(ctx(h, [cantidad('2026-09-09', 99), cantidad('2026-09-11', 15)]), '2026-09-01')
  assert.equal(serie.objetivo, 20)
  assert.deepEqual(serie.dias, [
    { fecha: '2026-09-10', valor: 0 }, { fecha: '2026-09-11', valor: 15 }, { fecha: '2026-09-12', valor: 0 },
  ])
})

test('valores diarios: objetivo solo en los diarios; el límite usa el valor decimal', () => {
  const semanal = habito({ tipo_objetivo: 'CUANTITATIVO', frecuencia: 'SEMANAL', objetivo_valor: 100 })
  assert.equal(p.valoresDiarios(ctx(semanal), '2026-09-11').objetivo, null)
  const limite = habito({ tipo_objetivo: 'LIMITE_MAXIMO', limite_maximo: 2.5 })
  const serie = p.valoresDiarios(ctx(limite, [hecho('2026-09-12', { valor_decimal: 1.5 })]), '2026-09-12')
  assert.deepEqual(serie, { objetivo: 2.5, dias: [{ fecha: '2026-09-12', valor: 1.5 }] })
  assert.equal(p.valoresDiarios(ctx(habito()), '2026-09-01'), null)
})

test('etiquetas diarias: día en cada barra y mes donde empieza', () => {
  assert.deepEqual(x.etiquetasDiarias(['2026-08-31', '2026-09-01', '2026-09-02']).map((e) => e.arriba), ['31', '1', '2'])
  const abajo = x.etiquetasDiarias(['2026-08-31', '2026-09-01', '2026-09-02']).map((e) => e.abajo)
  assert.equal(abajo[0], '') // demasiado cerca del cambio de mes para no pisarse
  assert.match(abajo[1], /^sep.* 26$/)
  assert.equal(abajo[2], '')
  // La última barra, que es la que se ve al abrir, dice su mes si el cambio queda lejos
  const lejos = x.etiquetasDiarias(f.rango('2026-08-30', '2026-09-20')).map((e) => e.abajo)
  assert.match(lejos.at(-1), /^sep.* 26$/)
})

// ── Cumplimiento mensual por hábito ─────────────────────────────────────────

const HOY_MH = '2026-09-12'
const DESDE_MH = '2026-03-01'
const datosMensuales = () => {
  const registros = (desde) => f.rango(desde, HOY_MH).filter((_, i) => i % 3 !== 0).map((d) => hecho(d, { valor_decimal: 1 }))
  const de = (id, categoria_id, extra, desde = DESDE_MH, pausas = []) => analizado(
    habito({ id, nombre: `H${id}`, categoria_id, orden: id, fecha_inicio: desde, ...extra }),
    registros(desde), DESDE_MH, HOY_MH, { pausas: pausas.map((p) => ({ ...p, habito_id: id })) })
  return [
    de(1, 1, {}),
    de(2, 1, { frecuencia: 'SEMANAL', veces_por_dia: 4 }, '2026-06-18'),
    de(3, 2, { frecuencia: 'MENSUAL', veces_por_dia: 25 }),
    de(4, 2, { tipo_objetivo: 'LIMITE_MAXIMO', limite_maximo: 0.5 }),
    de(5, 9, { pausado: true }, DESDE_MH, [{ fecha_inicio: '2026-05-01', fecha_fin: '2026-06-01' }, { fecha_inicio: '2026-09-01', fecha_fin: null }]),
  ]
}

test('mensual por hábito: cada mes coincide con el cálculo existente y con la categoría de un solo hábito', () => {
  const datos = datosMensuales()
  const { length } = datos
  const lista = e.mensualPorHabito(datos, DESDE_MH, HOY_MH)
  assert.equal(lista.length, length)
  lista.forEach((h, i) => {
    const d = datos[i]
    const esperado = new Map(c.evolucion(d.periodos, 'mes', Infinity).map((g) => [g.inicio, g.valor]))
    assert.equal(h.meses.length, 7)
    for (const m of h.meses) assert.equal(m.valor, esperado.get(m.inicio) ?? null)
    const [categoria] = e.porCategoria([d], [{ id: d.habito.categoria_id, nombre: 'x' }], DESDE_MH, HOY_MH)
    const conDato = h.meses.filter((m) => m.valor != null)
    // Un hábito en pausa pesa menos, pero solo sigue siendo su propio porcentaje
    conDato.forEach((m) => assert.ok(Math.abs(categoria.meses.find((x) => x.inicio === m.inicio).valor - m.valor) < 1e-6))
    assert.equal(categoria.meses.length, conDato.length)
  })
})

test('mensual por hábito: el porcentaje del rango es el de «Por hábito»', () => {
  const datos = datosMensuales()
  e.mensualPorHabito(datos, DESDE_MH, HOY_MH).forEach((h, i) => assert.equal(h.pct, datos[i].pct))
})

test('mensual por hábito: antes del alta y en pausa queda vacío; límite, semanal y mensual', () => {
  const lista = e.mensualPorHabito(datosMensuales(), DESDE_MH, HOY_MH)
  const mes = (id, inicio) => lista.find((h) => h.id === id).meses.find((m) => m.inicio === inicio)
  assert.equal(mes(2, '2026-05-01').valor, null)
  assert.notEqual(mes(2, '2026-06-01').valor, null)
  assert.equal(mes(5, '2026-05-01').valor, null)
  assert.equal(mes(5, '2026-05-01').total, 0)
  // Límite: 1 en los días con registro supera el 0,5; los días sin registro cumplen
  const limite = mes(4, '2026-04-01')
  assert.deepEqual([limite.cumplidos, limite.total], [10, 30])
  const semanal = mes(2, '2026-07-01')
  assert.deepEqual([semanal.total, semanal.cumplidos <= semanal.total], [4, true])
  assert.equal(mes(3, '2026-04-01').total, 1)
  assert.equal(mes(3, '2026-09-01').valor, null)
})

test('mensual por hábito: orden por categoría y «peor primero» estable, sin faltas ni repetidos', () => {
  const categorias = [{ id: 1, nombre: 'Uno' }, { id: 2, nombre: 'Dos' }]
  const lista = e.mensualPorHabito(datosMensuales(), DESDE_MH, HOY_MH)
  const ids = (grupos) => grupos.flatMap((g) => g.habitos.map((h) => h.id))
  const porCategoria = e.ordenarPorHabito(lista, categorias, 'categoria')
  assert.deepEqual(porCategoria.map((g) => g.nombre), ['Uno', 'Dos', 'Sin categoría'])
  assert.deepEqual(ids(porCategoria), [1, 2, 3, 4, 5])
  const empatados = [0.5, 0.2, 0.5, 0.2].map((pct, i) => ({ id: i + 1, pct }))
  assert.deepEqual(ids(e.ordenarPorHabito(empatados, categorias, 'peor')), [2, 4, 1, 3])
  const peor = e.ordenarPorHabito(lista, categorias, 'peor')
  assert.deepEqual(ids(peor).sort(), [1, 2, 3, 4, 5])
  assert.ok(peor[0].habitos.every((h, i, l) => i === 0 || l[i - 1].pct <= h.pct))
})

test('mensual por hábito: «peor primero» deja al final los hábitos sin periodos cerrados', () => {
  const lista = [
    { id: 1, pct: 0, sinDatos: true }, { id: 2, pct: 0.9, sinDatos: false },
    { id: 3, pct: 0, sinDatos: false }, { id: 4, pct: 0, sinDatos: true },
  ]
  assert.deepEqual(e.ordenarPorHabito(lista, [], 'peor')[0].habitos.map((h) => h.id), [3, 2, 1, 4])
  // Con datos reales: un hábito dado de alta hoy no tiene ningún periodo cerrado
  const nuevo = analizado(habito({ id: 9, fecha_inicio: HOY_MH }), [], DESDE_MH, HOY_MH)
  const datos = e.mensualPorHabito([nuevo, ...datosMensuales()], DESDE_MH, HOY_MH)
  assert.equal(e.ordenarPorHabito(datos, [], 'peor')[0].habitos.at(-1).id, 9)
})

test('mensual por hábito: por cantidad, la lectura da lo sumado frente al objetivo del periodo', () => {
  const de = (extra, registros) => e.mensualPorHabito([analizado(
    habito({ tipo_objetivo: 'CUANTITATIVO', tipo_medicion: 'PROPORCIONAL', unidad: 'páginas', ...extra }),
    registros, '2026-09-01', '2026-09-12')], '2026-09-01', '2026-09-12')[0]
  const diario = de({ objetivo_valor: 10 }, [cantidad('2026-09-01', 4), cantidad('2026-09-02', 25)])
  assert.deepEqual([diario.meses[0].cantidad, diario.meses[0].objetivo], [29, 110])
  assert.match(e.textoMes(diario, diario.meses[0]), /^sept? 2026 \(en curso\): 29 de 110 páginas · 13 %$/)
  // Semanal: el objetivo es el de las semanas cerradas, no el de los días
  const semanal = de({ frecuencia: 'SEMANAL', objetivo_valor: 20, unidad: null }, [cantidad('2026-09-02', 7.5)])
  assert.match(e.textoMes(semanal, semanal.meses[0]), /: 7,5 de 20 · 38 %$/)
  // Los demás siguen contando periodos, y un mes sin datos lo dice
  const veces = e.mensualPorHabito(datosMensuales(), DESDE_MH, HOY_MH)
  assert.match(e.textoMes(veces[0], veces[0].meses[0]), /: \d+ de \d+ días · \d+ %$/)
  assert.match(e.textoMes(veces[1], veces[1].meses[0]), /: sin datos$/)
})

// ── H6f: semanas cumplidas, falladas y superadas ────────────────────────────

const analizadoH6f = (h, registros, hoy, desde, pausas = []) => c.analizar(
  { habitos: [h], versiones: [], pausas: pausas.map((x) => ({ habito_id: h.id, ...x })) },
  registros.map(([fecha, r]) => ({ habito_id: h.id, ...r, fecha })), desde, hoy)[0]
const natacion = habito({ frecuencia: 'SEMANAL', veces_por_dia: 1, tipo_medicion: 'PROPORCIONAL_SIN_TOPE', fecha_inicio: '2026-09-07' })

// Semanas desde el lunes 7 de septiembre: nada, dos veces, una vez, pausa entera, partida por pausa y en curso
const sesiones = ['2026-09-14', '2026-09-16', '2026-09-21', '2026-10-05', '2026-10-14'].map((d) => hecho(d))
const pausas = [{ fecha_inicio: '2026-09-28', fecha_fin: '2026-10-05' }, { fecha_inicio: '2026-10-07', fecha_fin: '2026-10-12' }]
const semanas = () => analizadoH6f(natacion, sesiones, '2026-10-15', '2026-09-07', pausas)

test('H6f: fallada, superada, exacta, en pausa y partida por pausa; la semana en curso no se juzga', () => {
  assert.deepEqual(p.resultadosPorPeriodo(semanas(), '2026-09-07').map((r) => [r.clave, r.estado, r.real]), [
    ['2026-09-07', 'fallada', 0], ['2026-09-14', 'superada', 2], ['2026-09-21', 'cumplida', 1],
    ['2026-09-28', 'pausa', undefined], ['2026-10-05', 'cumplida', 1],
  ])
})

test('H6f: semana a medias por cantidad, semana al 205 % y mes', () => {
  const h = habito({ frecuencia: 'SEMANAL', tipo_objetivo: 'CUANTITATIVO', objetivo_valor: 49000, unidad: 'Pasos', tipo_medicion: 'PROPORCIONAL_SIN_TOPE', fecha_inicio: '2026-09-07' })
  const d = analizadoH6f(h, [cantidad('2026-09-08', 27893), cantidad('2026-09-15', 100450)], '2026-09-22', '2026-09-07')
  const [media, doble] = p.resultadosPorPeriodo(d, '2026-09-07')
  assert.equal(media.estado, 'fallada')
  assert.equal(p.porCienReal(media.real), 57)
  assert.equal(p.textoValorReal(h, media), '27.893 de 49.000 Pasos')
  assert.equal(doble.estado, 'superada')
  assert.equal(p.porCienReal(doble.real), 205)

  const mensual = habito({ frecuencia: 'MENSUAL', veces_por_dia: 2, fecha_inicio: '2026-09-01' })
  const m = analizadoH6f(mensual, [hecho('2026-09-03')], '2026-11-02', '2026-09-01')
  assert.deepEqual(p.resultadosPorPeriodo(m, '2026-09-01').map((r) => [r.clave, r.estado, r.real]),
    [['2026-09-01', 'fallada', 0.5], ['2026-10-01', 'fallada', 0]])
})

test('H6f: el redondeo no convierte en 100 % lo que no llega ni lo que se pasa', () => {
  assert.deepEqual([0.999, 1, 1.001].map(p.porCienReal), [99, 100, 101])
})

test('H6f: cada día con actividad del mapa coincide con lo que dibuja la gráfica en su semana', () => {
  const d = semanas()
  const porSemana = new Map(p.resultadosPorPeriodo(d, '2026-09-07').map((r) => [r.clave, r.estado]))
  const mapa = p.mapaPorPeriodos(d, '2026-09-07', '2026-10-15')
  for (const dia of mapa.filter((x) => x.resultado && x.estado === 'cumplido')) {
    const estado = porSemana.get(f.lunes(dia.fecha)) ?? 'enCurso'
    assert.equal(dia.resultado.estado, estado, dia.fecha)
    assert.equal(dia.clase, { fallada: 'semanaNo', enCurso: 'semanaCurso' }[estado] ?? 'cumplido', dia.fecha)
  }
  assert.equal(mapa.filter((x) => x.resultado && x.estado === 'cumplido').length, 5)
  assert.equal(mapa.find((x) => x.fecha === '2026-09-30').clase, 'pausa')
})

const diasDeSemana = (mapa, desde) => mapa.filter((x) => f.lunes(x.fecha) === desde).map((x) => [x.clase, x.resultado?.estado ?? null])
const todos = (mapa, desde) => [...new Set(diasDeSemana(mapa, desde).map(String))]

test('H6f: en una semana no cumplida los días sin actividad van en ámbar suave; el resto no cambia', () => {
  const mapa = p.mapaPorPeriodos(semanas(), '2026-09-07', '2026-10-15')
  assert.deepEqual(todos(mapa, '2026-09-07'), ['semanaNoVacio,fallada']) // al 0 %
  assert.deepEqual(todos(mapa, '2026-09-21'), ['cumplido,cumplida', 'sinActividad,']) // cumplida: vacíos grises
  assert.deepEqual(todos(mapa, '2026-09-28'), ['pausa,'])
  assert.ok(diasDeSemana(mapa, '2026-10-12').every(([clase]) => !clase.startsWith('semanaNo'))) // en curso

  const doble = analizadoH6f({ ...natacion, veces_por_dia: 3 }, [hecho('2026-09-09')], '2026-09-17', '2026-09-07')
  const aMedias = p.mapaPorPeriodos(doble, '2026-09-07', '2026-09-17')
  assert.deepEqual(todos(aMedias, '2026-09-07'), ['semanaNoVacio,fallada', 'semanaNo,fallada'])
  assert.ok(diasDeSemana(aMedias, '2026-09-14').every(([clase]) => clase !== 'semanaNoVacio'))
})

test('H6f: la nota solo sale cuando lo hecho de más compensa, y las cifras no cambian', () => {
  const d = semanas()
  const antes = JSON.stringify([d.pct, d.periodos, d.racha, p.cifrasDeHabito(d, '2026-09-07', '2026-10-15'), p.mapaHabito(d, '2026-09-07', '2026-10-15')])
  assert.deepEqual(p.notaCompensa(d, '2026-09-07'), { total: 100, periodos: 75 })
  p.resultadosPorPeriodo(d, '2026-09-07')
  p.mapaPorPeriodos(d, '2026-09-07', '2026-10-15')
  assert.equal(JSON.stringify([d.pct, d.periodos, d.racha, p.cifrasDeHabito(d, '2026-09-07', '2026-10-15'), p.mapaHabito(d, '2026-09-07', '2026-10-15')]), antes)
  const conTope = analizadoH6f({ ...natacion, tipo_medicion: 'PROPORCIONAL_CON_TOPE' }, sesiones, '2026-10-15', '2026-09-07', pausas)
  assert.equal(p.notaCompensa(conTope, '2026-09-07'), null)
  assert.deepEqual(p.resultadosPorPeriodo(analizadoH6f(habito(), [], '2026-09-12', '2026-09-01'), '2026-09-01'), [])
})

// ── H6i: el cumplimiento mensual se explica a sí mismo ──────────────────────

const HOY_I = '2026-11-02'
const mensualH6i = (h, registros, pausas = []) => e.mensualPorHabito([analizadoH6f(h, registros, HOY_I, '2026-08-01', pausas)], '2026-08-01', HOY_I)[0]
const mesI = (h, inicio) => h.meses.find((m) => m.inicio === inicio)

test('H6i: semanal con pausa: 1/2 en septiembre, 3/4 en octubre, y antes del alta', () => {
  // Septiembre: una semana fallada, una hecha y dos en pausa. Octubre: una fallada de cuatro
  const h = mensualH6i(natacion, ['2026-09-15', '2026-10-06', '2026-10-20', '2026-10-27'].map((d) => hecho(d)),
    [{ fecha_inicio: '2026-09-21', fecha_fin: '2026-10-05' }])
  const sept = mesI(h, '2026-09-01')
  assert.deepEqual([sept.cumplidos, sept.total, sept.enPausa, sept.valor], [1, 2, 2, 0.5])
  assert.equal(e.rotuloMes(sept), '1/2')
  assert.match(e.lecturaMes(h, sept), /^sept? 2026: 1 de 2 semanas cumplidas · 2 semanas en pausa · 50 %$/)
  assert.equal(e.rotuloMes(mesI(h, '2026-10-01')), '3/4')
  assert.match(e.lecturaMes(h, mesI(h, '2026-10-01')), /: 3 de 4 semanas cumplidas · 75 %$/)
  const antes = mesI(h, '2026-08-01')
  assert.equal(antes.hueco, 'alta')
  assert.match(e.lecturaMes(h, antes), /: sin datos aún$/)
  assert.deepEqual(e.celdasMes(antes), ['—', '—', '—', 'sin datos aún'])
})

test('H6i: en sí/no, la etiqueta dividida es el porcentaje de la barra (diario, semanal y mensual)', () => {
  const casos = [
    habito({ fecha_inicio: '2026-09-01' }),
    natacion,
    habito({ frecuencia: 'MENSUAL', veces_por_dia: 1, fecha_inicio: '2026-08-01' }),
  ]
  for (const caso of casos) {
    const h = mensualH6i(caso, ['2026-09-02', '2026-09-15', '2026-10-06'].map((d) => hecho(d)))
    const conBarra = h.meses.filter((m) => m.valor != null)
    assert.ok(conBarra.length > 0)
    for (const m of conBarra) {
      assert.ok(Math.abs(m.cumplidos / m.total - m.valor) < 1e-9, `${caso.frecuencia} ${m.inicio}`)
      assert.ok(e.lecturaMes(h, m).includes(`${m.cumplidos} de ${m.total} `))
      assert.ok(!e.lecturaMes(h, m).includes('avance medio'))
    }
  }
})

test('H6i: mes entero en pausa', () => {
  const h = mensualH6i(habito({ fecha_inicio: '2026-09-01' }), [], [{ fecha_inicio: '2026-10-01', fecha_fin: '2026-11-01' }])
  const oct = mesI(h, '2026-10-01')
  assert.deepEqual([oct.valor, oct.total, oct.enPausa, oct.hueco], [null, 0, 31, 'pausa'])
  assert.match(e.lecturaMes(h, oct), /: mes entero en pausa$/)
  assert.deepEqual(e.celdasMes(oct), [0, 0, 31, 'pausa'])
})

test('H6i: por cantidad, lo sumado, los periodos cumplidos y el aviso de avance medio', () => {
  const h = mensualH6i(habito({ frecuencia: 'SEMANAL', tipo_objetivo: 'CUANTITATIVO', objetivo_valor: 100, unidad: 'km', tipo_medicion: 'PROPORCIONAL_SIN_TOPE', fecha_inicio: '2026-09-07' }),
    [cantidad('2026-09-08', 100), cantidad('2026-09-15', 50), cantidad('2026-09-22', 100), cantidad('2026-09-29', 100)])
  const sept = mesI(h, '2026-09-01')
  assert.equal(e.rotuloMes(sept), '3/4')
  assert.match(e.lecturaMes(h, sept), /: 350 de 400 km · 3 de 4 semanas cumplidas · 88 % de avance medio$/)
})

test('H6i: la categoría suma sus hábitos sin tocar sus cifras', () => {
  const datos = [analizadoH6f({ ...natacion, categoria_id: 7 }, [hecho('2026-09-15')], HOY_I, '2026-08-01')]
  const categorias = [{ id: 7, nombre: 'x' }]
  const [cat] = e.porCategoria(datos, categorias, '2026-08-01', HOY_I)
  const antes = JSON.stringify([cat, datos[0].pct, datos[0].periodos])
  const meses = e.desgloseCategoria(cat.meses, e.mensualPorHabito(datos, '2026-08-01', HOY_I))
  assert.equal(JSON.stringify([cat, datos[0].pct, datos[0].periodos]), antes)
  for (const m of meses) assert.equal(m.valor, cat.meses.find((x) => x.inicio === m.inicio)?.valor ?? null)
  assert.equal(meses[0].hueco, 'alta')
  const sept = meses.find((m) => m.inicio === '2026-09-01')
  assert.match(e.lecturaCategoria(sept), /: 25 % · media ponderada de 1 hábito · 1 de 4 periodos cumplidos$/)
})

// Panel de análisis (H9): tramos, variación y barras
const lea = (q) => u.leerPestana(new URLSearchParams(q))

test('las pestañas antiguas y las desconocidas llevan a Resumen', () => {
  for (const q of ['', 'pestana=hoy', 'pestana=estadisticas', 'pestana=otra']) assert.equal(lea(q), 'resumen')
  assert.equal(lea('pestana=habitos'), 'habitos')
  assert.equal(lea('pestana=habito'), 'habito')
})

test('tramos que se comparan en cada rango', () => {
  const hoy = '2026-12-28'
  assert.deepEqual(pn.tramos('30d', hoy), { actual: ['2026-11-29', hoy], anterior: ['2026-10-30', '2026-11-28'] })
  assert.deepEqual(pn.tramos('90d', hoy), { actual: ['2026-09-30', hoy], anterior: ['2026-07-02', '2026-09-29'] })
  assert.deepEqual(pn.tramos('12m', hoy), { actual: ['2026-06-29', hoy], anterior: ['2025-12-29', '2026-06-28'] })
  assert.deepEqual(pn.tramos('todo', hoy, '2026-12-09'), { actual: ['2026-12-19', hoy], anterior: ['2026-12-09', '2026-12-18'] })
})

const diario = (extra, fechas, hoy = '2026-12-28') => {
  const h = habito({ fecha_inicio: '2026-10-30', ...extra })
  const defs = { categorias: [], versiones: [], pausas: [], habitos: [h], tareas: [] }
  return c.analizar(defs, fechas.map((fecha) => ({ habito_id: h.id, fecha, completado: true })), h.fecha_inicio, hoy)[0]
}

test('la variación es la media del tramo actual menos la del anterior', () => {
  const t = pn.tramos('30d', '2026-12-28')
  // Nada en el tramo anterior y todo en el actual (hoy no está cerrado)
  const d = diario({}, f.rango('2026-11-29', '2026-12-27'))
  assert.deepEqual(pn.variacion(d, t), { actual: 1, anterior: 0, puntos: 100 })
  assert.equal(pn.flecha(pn.variacion(d, t).puntos), '▲ +100')
  assert.equal(pn.variacion({ ...d, habito: { ...d.habito, pausado: true } }, t).puntos, null)
})

test('si falta un tramo no hay variación', () => {
  const d = diario({ fecha_inicio: '2026-12-08' }, f.rango('2026-12-08', '2026-12-27'))
  const v = pn.variacion(d, pn.tramos('30d', '2026-12-28'))
  assert.equal(v.puntos, null)
  assert.equal(pn.flecha(v.puntos), '—')
  assert.equal(pn.variacionGrupo([v]).puntos, null)
  assert.equal(pn.tendenciaDe(v, false, '30d').titulo, 'Sin comparación')
})

test('todas las tarjetas de un rango tienen las mismas barras', () => {
  const hoy = '2026-12-28'
  const corto = diario({ fecha_inicio: '2026-12-08' }, [])
  const mensual = diario({ frecuencia: 'MENSUAL', veces_por_dia: 19, fecha_inicio: '2025-11-03' }, f.rango('2026-12-01', '2026-12-27'))
  for (const [clave, n] of [['30d', 28], ['90d', 13], ['12m', 12]]) {
    for (const d of [corto, mensual]) assert.equal(pn.barrasTarjeta(d, clave, hoy, '2025-11-03').length, n)
  }
  assert.equal(pn.barrasTarjeta(corto, 'todo', hoy, '2025-11-03').length, pn.barrasTarjeta(mensual, 'todo', hoy, '2025-11-03').length)
  // En objetivo mensual la barra de la semana es la proporción de días con actividad
  assert.equal(pn.barrasTarjeta(mensual, '90d', hoy, '2025-11-03').at(-1).valor, 1)
  // Antes del alta, rayado y no 0 %
  assert.equal(pn.barrasTarjeta(corto, '90d', hoy, '2025-11-03')[0].valor, null)
  assert.equal(pn.barrasTarjeta(corto, '30d', hoy, '2025-11-03')[0].estado, 'vacio')
})

test('el % de cada ficha es el de siempre y los pausados van al final', () => {
  const activo = diario({}, f.rango('2026-11-29', '2026-12-10'))
  const pausado = { ...diario({ id: 2 }, f.rango('2026-10-30', '2026-12-27')), habito: { ...activo.habito, id: 2, pausado: true } }
  const lista = pn.fichas([pausado, activo], [], '30d', '2026-12-28')
  assert.deepEqual(lista.map((x) => [x.id, x.pct]), [[activo.habito.id, activo.pct], [2, pausado.pct]])
})

test('semanas del detalle: escala, cumplidas y mapa de calor de tamaño completo', () => {
  const d = diario({ fecha_inicio: '2026-11-02' }, f.rango('2026-11-02', '2026-12-27'))
  const x = pn.detalle(d, '30d', '2026-12-28')
  assert.equal(x.periodos.length, 4)
  assert.deepEqual([x.cumplidos, x.evaluados, x.suelo], [4, 4, 0.5])
  assert.equal(x.calor.celdas.length, x.calor.semanas * 7)
  assert.equal(x.calor.celdas[0].estado, 'cumplida')
  assert.equal(x.calor.celdas.at(-1).estado, 'fuera')
})

// ── H10: cifra global y máximo al mes ───────────────────────────────────────

test('con el tramo igual al rango, la franja da el mismo global que el KPI', () => {
  const registros = ['2026-08-20', '2026-08-21', '2026-09-02', '2026-09-03'].map((d) => hecho(d))
  const d = ctx(habito({ fecha_inicio: '2026-07-01' }), registros)
  const desde = f.sumarDias(d.hoy, -29)
  const datos = [{ ...d, dias: c.diasVidaEfectivos(d), pct: c.porcentaje(d.habito, c.periodosCerrados(d, desde)) }]
  assert.equal(pn.cambioGeneral(datos, '30d', d.hoy).actual, c.porcentajeGeneral(datos, d.hoy))
})

test('máximo al mes: consumo frente al límite, por meses', () => {
  const h = habito({ frecuencia: 'MENSUAL', tipo_objetivo: 'LIMITE_MAXIMO', limite_maximo: 10, fecha_inicio: '2026-07-01' })
  const registros = [['2026-08-05', 12], ['2026-09-03', 4]].map(([d, n]) => hecho(d, { valor_decimal: n }))
  const meses = pn.mesesDeMaximo(ctx(h, registros), '90d', '2026-09-12')
  assert.deepEqual(meses.map((m) => [m.clave, m.consumido, m.superado, m.enCurso]),
    [['2026-06-01', null, false, false], ['2026-07-01', 0, false, false], ['2026-08-01', 12, true, false], ['2026-09-01', 4, false, true]])
  assert.deepEqual(pn.resumenMaximo(meses), { cerrados: 2, dentro: 1, mejor: 0, peor: 12 })
})

test('máximo al mes a 12 meses: la gráfica empieza en el mes en que empieza el rango', () => {
  const h = habito({ frecuencia: 'MENSUAL', tipo_objetivo: 'LIMITE_MAXIMO', limite_maximo: 10, fecha_inicio: '2025-01-01' })
  const meses = pn.mesesDeMaximo(ctx(h), '12m', '2026-09-12')
  assert.deepEqual([meses.length, meses[0].clave, meses.at(-1).clave], [13, '2025-09-01', '2026-09-01'])
})

// ── H12: mapa de calor «Por día» ────────────────────────────────────────────

const dia = (d, fecha) => pn.celdaDia(d, fecha, d.hoy).dia

test('por día: en un diario se distinguen hecho, en parte, no hecho, pausa y fuera de su vida', () => {
  const d = ctx(habito({ tipo_objetivo: 'CUANTITATIVO', objetivo_valor: 10, unidad: 'pág.' }),
    [cantidad('2026-09-02', 10), cantidad('2026-09-03', 4)], '2026-09-12',
    { pausas: [{ fecha_inicio: '2026-09-05', fecha_fin: '2026-09-07' }] })
  assert.deepEqual(['2026-08-31', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-05', '2026-09-12', '2026-09-13'].map((f) => dia(d, f)),
    ['sin', 'hecho', 'parcial', 'no', 'pausa', 'sin', 'sin'])
  assert.equal(pn.celdaDia(d, '2026-09-03', d.hoy).cantidad, '4 pág.')
})

test('por día: en semanales y mensuales un día sin hacer no es un fallo', () => {
  for (const frecuencia of ['SEMANAL', 'MENSUAL']) {
    const d = ctx(habito({ frecuencia, veces_por_dia: 3 }), [hecho('2026-09-02')])
    assert.equal(dia(d, '2026-09-02'), 'hecho')
    assert.equal(dia(d, '2026-09-03'), 'sin')
    assert.equal(pn.recuentoDias(d, '2026-09-01'), null)
    assert.ok(!pn.leyendaDias(d.habito).some(([e]) => e === 'no' || e === 'parcial'))
  }
})

test('por día: en un máximo mensual se marca el consumo y coincide con los días con actividad', () => {
  const d = ctx(habito({ frecuencia: 'MENSUAL', tipo_objetivo: 'LIMITE_MAXIMO', limite_maximo: 4 }),
    ['2026-09-02', '2026-09-08'].map((f) => hecho(f, { valor_decimal: 1 })))
  const celdas = pn.mapaDeCalor(d, 'mes', '2026-09-01', d.hoy).celdas
  assert.equal(celdas.filter((c) => c.dia === 'hecho').length, 2)
  assert.equal(pn.detalle(d, '30d', d.hoy).diasActivos, 2)
})

test('por día: el recuento de un diario usa los días cerrados del %', () => {
  const d = ctx(habito(), ['2026-09-02', '2026-09-03', '2026-09-12'].map((f) => hecho(f)), '2026-09-12',
    { pausas: [{ fecha_inicio: '2026-09-05', fecha_fin: '2026-09-07' }] })
  assert.equal(pn.recuentoDias(d, '2026-09-01'), '2 de 9 días hechos (sin contar hoy)')
})

// ── H13: «Cómo se calcula» ──────────────────────────────────────────────────

test('el detalle reproduce el % de cada hábito, categoría y el general en los cuatro rangos', () => {
  const hoy = '2026-12-28'
  const dias = f.rango('2026-03-02', '2026-12-27')
  const base = { fecha_inicio: '2026-03-02', categoria_id: 1, archivado: false, orden: 0 }
  const definiciones = {
    categorias: [{ id: 1, nombre: 'Uno' }, { id: 2, nombre: 'Dos' }],
    versiones: [], tareas: [],
    habitos: [
      habito({ ...base, id: 1, frecuencia: 'MENSUAL', objetivo_porcentaje_dias: 60, tipo_medicion: 'PROPORCIONAL_SIN_TOPE', dificultad: 5 }),
      habito({ ...base, id: 2, frecuencia: 'MENSUAL', veces_por_dia: 12, tipo_medicion: 'PROPORCIONAL' }),
      habito({ ...base, id: 3, frecuencia: 'SEMANAL', veces_por_dia: 3, categoria_id: 2 }),
      habito({ ...base, id: 4, frecuencia: 'MENSUAL', tipo_objetivo: 'LIMITE_MAXIMO', limite_maximo: 9, categoria_id: 2 }),
      habito({ ...base, id: 5, pausado: true, fecha_inicio_pausa: '2026-10-01', categoria_id: 2 }),
      habito({ ...base, id: 6, fecha_inicio: hoy }),
    ],
    pausas: [{ habito_id: 5, fecha_inicio: '2026-10-01', fecha_fin: null }],
  }
  const registros = definiciones.habitos.flatMap((h) => dias.filter((_, i) => (i * 7 + h.id) % 11 < (i % 60 < 30 ? 9 : 3))
    .map((fecha) => ({ habito_id: h.id, fecha, completado: true, valor_progreso: 1, valor_decimal: 1 })))
  for (const rango of ['30d', '90d', '12m', 'todo']) {
    const desde = c.inicioRango(rango, hoy, definiciones.habitos)
    const datos = c.analizar(definiciones, registros, desde, hoy)
    const lista = pn.fichas(datos, definiciones.categorias, rango, hoy)
    for (const d of datos) {
      const x = det.calculoHabito(d, datos, hoy)
      const ficha = lista.find((y) => y.id === d.habito.id)
      assert.equal(pn.tanto(ficha.pct), x.pct == null ? '—' : `${x.pct} %`, `${rango} h${d.habito.id}`)
      if (x.n === 0) continue
      // Con lo que se ve (periodos y suma) se llega a la cifra
      const suma = x.filas.reduce((t, y) => t + y.vale, 0)
      assert.ok(Math.abs(suma - x.suma) < 1e-9)
      assert.ok(Math.abs(Math.min(suma / x.n * 100, 100) - x.pct) <= 0.5 + 1e-4)
      if (x.binario) assert.equal(x.cumplidos, suma)
      if (x.grupos) assert.equal(x.grupos.reduce((t, g) => t + g.filas.length, 0), x.n)
    }
    const global = det.calculoPonderado(datos, hoy)
    assert.equal(pn.tanto(pn.kpis(datos, lista, hoy, rango).general), `${global.pct} %`, rango)
    assert.equal(global.filas.reduce((t, y) => t + y.producto, 0), global.suma)
    assert.ok(Math.abs(global.media - global.pct) <= 0.5 + 1e-4)
    // El 5 está en pausa desde octubre: en 30 días no tiene nada que medir
    assert.deepEqual(global.sinCifra.map((y) => y.id), rango === '30d' ? [5, 6] : [6])
    if (rango !== '30d') assert.ok(global.filas.find((y) => y.id === 5).peso < global.filas.find((y) => y.id === 5).base)
    for (const k of pn.resumenCategorias(datos, lista, definiciones.categorias, desde, hoy)) {
      const x = det.calculoPonderado(datos.filter((d) => d.habito.categoria_id === k.id), hoy)
      assert.equal(pn.tanto(k.pct), `${x.pct} %`, `${rango} categoría ${k.id}`)
    }
  }
})

// ── Sin periodos cerrados en el rango, no cuenta ────────────────────────────

// Hoy es 31 para que «30 días» empiece ya en diciembre: ningún mes cerrado cae dentro
const HOY_SC = '2026-12-31'
const escenario = (habitos, pausas = []) => {
  const definiciones = { categorias: [{ id: 1, nombre: 'Uno' }, { id: 2, nombre: 'Dos' }], versiones: [], tareas: [], habitos, pausas }
  const registros = habitos.flatMap((h) => f.rango('2026-01-05', '2026-12-30').filter((_, i) => (i + h.id) % 3 !== 0)
    .map((fecha) => ({ habito_id: h.id, fecha, completado: true, valor_progreso: 1 })))
  return (rango) => {
    const desde = c.inicioRango(rango, HOY_SC, habitos)
    const datos = c.analizar(definiciones, registros, desde, HOY_SC)
    const lista = pn.fichas(datos, definiciones.categorias, rango, HOY_SC)
    const cats = pn.resumenCategorias(datos, lista, definiciones.categorias, desde, HOY_SC)
    return { datos, lista, cats, global: pn.kpis(datos, lista, HOY_SC, rango).general, detalle: det.calculoPonderado(datos, HOY_SC) }
  }
}
const sc = { fecha_inicio: '2026-01-05', archivado: false, orden: 0 }
const diarioSc = habito({ ...sc, id: 1, categoria_id: 1 })
const mensualSc = habito({ ...sc, id: 2, categoria_id: 2, frecuencia: 'MENSUAL', veces_por_dia: 10, dificultad: 5 })

test('un hábito sin periodos cerrados en el rango deja el global como si no existiera', () => {
  const con = escenario([diarioSc, mensualSc])
  const sin = escenario([diarioSc])
  const r = con('30d')
  assert.equal(r.global, sin('30d').global)
  assert.equal(r.lista.at(-1).id, 2)
  assert.equal(r.lista.at(-1).pct, null)
  assert.equal(r.cats.find((k) => k.id === 2).pct, null)
  assert.equal(r.cats.find((k) => k.id === 1).pct, r.global)
  assert.deepEqual(r.detalle.sinCifra.map((x) => x.id), [2])
  assert.deepEqual(r.detalle.filas.map((x) => x.id), [1])
  assert.equal(det.calculoHabito(r.datos[1], r.datos, HOY_SC).pct, null)
})

test('en los rangos en los que sí tiene periodos, vuelve a contar', () => {
  const con = escenario([diarioSc, mensualSc])
  for (const rango of ['90d', '12m', 'todo']) {
    const r = con(rango)
    assert.notEqual(r.cats.find((k) => k.id === 2).pct, null, rango)
    assert.equal(r.detalle.sinCifra.length, 0, rango)
    assert.equal(r.detalle.filas.length, 2, rango)
  }
})

test('si ninguno tiene periodos, ni la categoría ni el global tienen cifra', () => {
  const r = escenario([mensualSc])('30d')
  assert.equal(r.global, null)
  assert.equal(r.cats[0].pct, null)
  assert.equal(r.detalle.pct, null)
  assert.equal(pn.tanto(r.global), '—')
})

test('en pausa: cuenta si tiene periodos en el rango, no si no los tiene, y como el móvil si nunca tuvo', () => {
  const enPausa = (desde) => escenario([diarioSc, habito({ ...sc, id: 3, categoria_id: 2, pausado: true, fecha_inicio_pausa: desde })],
    [{ habito_id: 3, fecha_inicio: desde, fecha_fin: null }])
  // En pausa desde octubre: en 30 días no hay nada; en 90 días sí
  assert.equal(enPausa('2026-10-15')('30d').cats.find((k) => k.id === 2).pct, null)
  const r = enPausa('2026-10-15')('90d')
  assert.notEqual(r.cats.find((k) => k.id === 2).pct, null)
  assert.ok(r.detalle.filas.find((x) => x.id === 3).peso < r.detalle.filas.find((x) => x.id === 3).base)
  // En pausa desde el primer día: ya ha cerrado periodos por fecha, así que cuenta como 0
  for (const rango of ['30d', '90d', '12m', 'todo']) {
    const nunca = escenario([habito({ ...sc, id: 4, categoria_id: 2, fecha_inicio: '2026-12-01', pausado: true, fecha_inicio_pausa: '2026-12-01' })],
      [{ habito_id: 4, fecha_inicio: '2026-12-01', fecha_fin: null }])(rango)
    assert.equal(nunca.lista[0].pct, 0, rango)
  }
})

// ── A-H2: la pausa cuenta desde su fecha de inicio ──────────────────────────

const conPausa = (hoy, pausas, extra = {}) => c.analizar(
  { habitos: [habito({ fecha_inicio: '2026-12-01', ...extra })], versiones: [], pausas: pausas.map(([fecha_inicio, fecha_fin = null]) => ({ habito_id: 1, fecha_inicio, fecha_fin })) },
  ['2026-12-01', '2026-12-02', '2026-12-04'].map((d) => ({ habito_id: 1, ...hecho(d)[1], fecha: d })), '2026-12-01', hoy)[0]
const marcado = (inicio) => ({ pausado: true, fecha_inicio_pausa: inicio })

test('A-H2: pausa futura, activo hoy y en pausa desde el día de inicio', () => {
  // La nube puede traer el indicador puesto antes de tiempo, o no traerlo todavía
  for (const extra of [{}, marcado('2026-12-20')]) {
    const antes = conPausa('2026-12-10', [['2026-12-20']], extra)
    assert.equal(antes.habito.pausado, false)
    assert.equal(antes.programada.fecha_inicio, '2026-12-20')
    assert.equal(antes.hoyEstado === 'pausa', false)
  }
  const elDia = conPausa('2026-12-20', [['2026-12-20']])
  assert.deepEqual([elDia.habito.pausado, elDia.habito.fecha_inicio_pausa, elDia.programada], [true, '2026-12-20', null])
  assert.equal(c.estadoDia(elDia, '2026-12-19') === 'pausa', false)
  assert.equal(c.estadoDia(elDia, '2026-12-20'), 'pausa')
})

test('A-H2: pausa que empieza hoy, en curso, abierta, pasada y con fin programado', () => {
  assert.equal(conPausa('2026-12-10', [['2026-12-10']], marcado('2026-12-10')).habito.pausado, true)
  assert.equal(conPausa('2026-12-10', [['2026-12-05']], marcado('2026-12-05')).habito.pausado, true)
  assert.equal(conPausa('2026-12-10', [['2026-12-05', '2026-12-08']]).habito.pausado, false)
  assert.equal(conPausa('2026-12-10', [['2026-12-05', '2026-12-15']]).habito.pausado, true)
  assert.equal(conPausa('2026-12-15', [['2026-12-05', '2026-12-15']], marcado('2026-12-05')).habito.pausado, false)
  // Sin periodos (datos antiguos) manda lo recibido
  assert.equal(conPausa('2026-12-10', [], marcado('2026-12-05')).habito.pausado, true)
})

test('A-H2: cambiar la fecha de inicio cambia el día en que entra en pausa', () => {
  assert.equal(conPausa('2026-12-10', [['2026-12-09']]).habito.pausado, true)
  assert.equal(conPausa('2026-12-20', [['2026-12-28']]).habito.pausado, false)
})

test('A-H2: el peso baja desde el inicio de la pausa y, hasta entonces, las cifras no cambian', () => {
  const sin = conPausa('2026-12-10', [])
  const programada = conPausa('2026-12-10', [['2026-12-20']], marcado('2026-12-20'))
  for (const campo of ['pct', 'periodos', 'racha', 'dias', 'actual']) assert.deepEqual(programada[campo], sin[campo], campo)
  assert.deepEqual(c.pesoEnGeneral(programada, '2026-12-10'), c.pesoEnGeneral(sin, '2026-12-10'))
  const despues = conPausa('2027-03-20', [['2026-12-20']])
  assert.equal(c.pesoEnGeneral(despues, '2027-03-20').diasEnPausa, 90)
  assert.equal(p.historialDeHabito(programada, '2026-12-10').pausas.length, 0)
})

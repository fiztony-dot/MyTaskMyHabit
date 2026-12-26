import test from 'node:test'
import assert from 'node:assert/strict'
import * as c from '../src/lib/habitos/calculo.js'
import * as f from '../src/lib/habitos/fechas.js'
import { ampliar, descargarTodo } from '../src/lib/habitos/carga.js'
import * as t from '../src/lib/habitos/textos.js'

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

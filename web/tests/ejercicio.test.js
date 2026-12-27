// Todos los datos son inventados. Hoy es miércoles 23-12-2026.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as e from '../src/lib/ejercicio/calculo.js'
import { escalaAjustada, etiquetasEje, topeBarras, trozosLinea } from '../src/lib/ejercicio/ejes.js'
import * as fm from '../src/lib/ejercicio/formato.js'
import { descargar, tramos } from '../src/lib/ejercicio/carga.js'
import * as v from '../src/lib/ejercicio/vista.js'
import { apiDeEjemplo, datosDeEjemplo } from '../src/lib/ejercicio/ejemplo.js'
import { seGuarda } from '../src/lib/cacheApi.js'

const HOY = '2026-12-23'
let n = 0
const s = (fecha, extra = {}) => ({
  origen: 'x', inicio: `${fecha}T08:00:${String(n++ % 60).padStart(2, '0')}Z`, fin: `${fecha}T08:30:00Z`, desfaseSeg: 3600, fecha,
  tipo: 70, titulo: null, etiqueta: null, duracionSeg: 1800, activoSeg: null, distanciaM: null, kcalActivas: null,
  kcalTotales: null, fcMedia: null, fcMaxima: null, segmentos: [], ...extra,
})

test('la actividad es la etiqueta y, si no, el nombre del tipo', () => {
  assert.equal(e.nombreActividad(s(HOY, { tipo: 0 })), 'Entrenamiento libre')
  assert.equal(e.nombreActividad(s(HOY, { tipo: 0, etiqueta: 'Pádel' })), 'Pádel')
  assert.equal(e.nombreActividad(s(HOY, { tipo: 76 })), 'Tipo 76')
  assert.equal(e.nombreActividad(s(HOY, { tipo: 74, etiqueta: '  ' })), 'Natación en piscina')
  assert.equal(e.nombreActividad(s(HOY, { tipo: 9, titulo: 'Título del reloj' })), 'Bicicleta estática')
})

test('la etiqueta cambia la actividad del reparto', () => {
  const r = e.porActividad([s(HOY, { tipo: 0, etiqueta: 'Pádel', duracionSeg: 5400 }), s(HOY, { tipo: 0 })])
  assert.deepEqual(r.map((a) => [a.actividad, a.sesiones, a.pct]), [['Pádel', 1, 0.75], ['Entrenamiento libre', 1, 0.25]])
})

test('los valores ausentes no son cero', () => {
  const t = e.totales([s(HOY), s(HOY)])
  assert.deepEqual([t.distanciaM, t.kcal, t.fcMedia, t.mediaDistanciaM], [null, null, null, null])
  assert.equal(fm.distancia(t.distanciaM), '—')
  const u = e.totales([s(HOY, { distanciaM: 1000, fcMedia: 120, duracionSeg: 600 }), s(HOY, { fcMedia: 150, duracionSeg: 1200 }), s(HOY)])
  assert.deepEqual([u.distanciaM, u.mediaDistanciaM, u.fcMedia], [1000, 1000, 140])
  assert.equal(e.totales([]).mediaSeg, null)
})

test('semanas de lunes a domingo, con las vacías, la parcial y la en curso', () => {
  const lista = [s('2026-12-03'), s('2026-12-06'), s('2026-12-21')]
  const sem = e.periodos(lista, 'semana', '2026-12-02', HOY)
  assert.deepEqual(sem.map((p) => [p.inicio, p.sesiones, p.parcial, p.enCurso, p.entero]), [
    ['2026-11-30', 2, true, false, false],
    ['2026-12-07', 0, false, false, true],
    ['2026-12-14', 0, false, false, true],
    ['2026-12-21', 1, false, true, false],
  ])
})

test('meses: solo son enteros los cerrados y completos', () => {
  const m = e.periodos([s('2026-11-10'), s('2026-12-01')], 'mes', '2026-10-15', HOY)
  assert.deepEqual(m.map((p) => [p.inicio, p.sesiones, p.entero]), [['2026-10-01', 0, false], ['2026-11-01', 1, true], ['2026-12-01', 1, false]])
})

test('ventana: nada antes del primer dato', () => {
  assert.equal(e.primeraFecha([s('2026-12-10')], [{ fecha: '2026-12-08', bpm: 60 }]), '2026-12-08')
  assert.equal(e.primeraFecha([], []), null)
  assert.equal(e.ventana('30d', HOY, '2026-12-08').desde, '2026-12-08')
  assert.equal(e.ventana('30d', HOY, '2025-01-01').desde, '2026-11-24')
  assert.equal(e.ventana('90d', HOY, '2025-01-01').desde, '2026-09-25')
  assert.equal(e.ventana('12m', HOY, '2025-01-01').desde, '2025-12-24')
  assert.equal(e.ventana('todo', HOY, '2025-01-01').desde, '2025-01-01')
})

test('mejor y peor semana: solo enteras; la peor, solo con sesión', () => {
  // La del 14 está vacía y la del 21, en curso: ninguna puede ser la peor
  const lista = [s('2026-11-30', { duracionSeg: 7200 }), s('2026-12-07', { duracionSeg: 3600 }), s('2026-12-21', { duracionSeg: 60 })]
  const { mejor, peor } = e.mejorPeor(e.periodos(lista, 'semana', '2026-11-30', HOY))
  assert.deepEqual([mejor.inicio, peor.inicio], ['2026-11-30', '2026-12-07'])
  const vacias = e.mejorPeor(e.periodos([s('2026-12-22')], 'semana', '2026-12-07', HOY))
  assert.equal(vacias.peor, null)
  assert.equal(vacias.mejor.sesiones, 0)
  assert.deepEqual(e.mejorPeor(e.periodos([], 'semana', '2026-12-21', HOY)), { mejor: null, peor: null })
})

test('racha: la semana en curso suma si tiene sesión y no rompe si está vacía', () => {
  const de = (fechas) => e.rachaSemanas(e.periodos(fechas.map((f) => s(f)), 'semana', '2026-11-23', HOY))
  assert.deepEqual(de(['2026-11-23', '2026-11-30', '2026-12-14', '2026-12-22']), { actual: 2, mejor: 2 })
  assert.deepEqual(de(['2026-12-07', '2026-12-14']), { actual: 2, mejor: 2 })
  assert.deepEqual(de(['2026-11-23', '2026-11-30']), { actual: 0, mejor: 2 })
})

test('comparativa con el periodo anterior: sin hoy, mismos días y solo si hay datos', () => {
  const lista = [s('2026-10-30'), s('2026-11-25'), s('2026-12-22'), s(HOY)]
  const c = e.comparativaAnterior(lista, '30d', HOY, '2026-01-01')
  assert.deepEqual([c.actual.desde, c.actual.hasta, c.actual.sesiones], ['2026-11-24', '2026-12-22', 2])
  assert.deepEqual([c.anterior.desde, c.anterior.hasta, c.anterior.dias, c.anterior.sesiones], ['2026-10-26', '2026-11-23', 29, 1])
  assert.deepEqual(e.comparativaAnterior(lista, '30d', HOY, '2026-11-01'), { disponible: false })
  assert.equal(e.comparativaAnterior(lista, 'todo', HOY, '2026-01-01'), null)
})

test('esta semana frente a la anterior, hasta el mismo día', () => {
  const c = e.comparativaSemana([s('2026-12-15'), s('2026-12-18'), s('2026-12-21'), s(HOY)], HOY, '2026-01-01')
  assert.deepEqual([c.actual.sesiones, c.anterior.sesiones, c.anterior.hasta], [1, 1, '2026-12-15'])
  assert.equal(e.comparativaSemana([], '2026-12-21', '2026-01-01'), null)
  assert.equal(e.comparativaSemana([], HOY, '2026-12-20'), null)
})

test('tendencia: cambio a partir del 5 %, por semana, y datos insuficientes', () => {
  assert.equal(e.cambio(104, 100).sentido, 'igual')
  assert.equal(e.cambio(105, 100).sentido, 'sube')
  assert.equal(e.cambio(95, 100).sentido, 'baja')
  assert.equal(e.cambio(1, 0).sentido, 'sube')
  assert.equal(e.cambio(null, 10).sentido, 'sinDatos')
  // Una sesión cada día en las dos ventanas: igual ritmo por semana
  const dias = Array.from({ length: 121 }, (_, i) => new Date(Date.UTC(2026, 7, 25 + i)).toISOString().slice(0, 10))
  const t = e.tendencia(dias.map((f) => s(f)), HOY, '2026-01-01')
  assert.deepEqual([t.sesiones.sentido, t.duracionSeg.sentido, t.distanciaM.sentido], ['igual', 'igual', 'sinDatos'])
  assert.equal(e.tendencia([s('2026-12-01')], HOY, '2026-12-01'), null)
  assert.equal(e.tendenciaReposo([], HOY, '2026-01-01'), null)
  const reposo = [{ fecha: '2026-10-01', bpm: 60 }, { fecha: '2026-12-01', bpm: 54 }]
  assert.equal(e.tendenciaReposo(reposo, HOY, '2026-01-01').sentido, 'baja')
})

test('mapa de calor: 12 meses, niveles, sin datos antes del primero y hoy en curso', () => {
  const lista = [s('2026-12-20', { duracionSeg: 3600 }), s('2026-12-20', { duracionSeg: 1800 })]
  const dias = e.mapaCalor(lista, HOY, '2026-12-01')
  assert.deepEqual([dias[0].fecha, dias.at(-1).fecha, dias.at(-1).enCurso], ['2025-12-24', HOY, true])
  const d = dias.find((x) => x.fecha === '2026-12-20')
  assert.deepEqual([d.sesiones, d.minutos, e.nivel(d.minutos, 'minutos'), e.nivel(d.sesiones, 'sesiones')], [2, 90, 4, 2])
  assert.equal(dias.find((x) => x.fecha === '2026-11-30').sinDatos, true)
  assert.equal(dias.find((x) => x.fecha === '2026-12-01').sinDatos, false)
  assert.deepEqual([e.nivel(0, 'minutos'), e.nivel(29, 'minutos'), e.nivel(30, 'minutos')], [0, 1, 2])
})

test('natación: ritmo, tramos, descansos y ausentes', () => {
  const g = (a, b, tipo) => ({ inicio: `2026-12-20T08:0${a}:00Z`, fin: `2026-12-20T08:0${b}:00Z`, tipo, repeticiones: null })
  const x = s('2026-12-20', {
    inicio: '2026-12-20T08:00:00Z', tipo: 74, duracionSeg: 180, activoSeg: 120, distanciaM: 100,
    segmentos: [g(0, 1, 62), g(1, 2, 44), g(2, 3, 62)],
  })
  const r = e.natacion(x)
  assert.deepEqual([r.ritmo, r.pausaSeg, r.tramos, r.descansos], [120, 60, 2, 1])
  assert.equal(fm.reloj(r.ritmo), '2:00')
  const sin = e.natacion({ ...x, distanciaM: null, activoSeg: null, segmentos: [] })
  assert.deepEqual([sin.ritmo, sin.pausaSeg, sin.tramos, sin.descansos], [null, null, null, null])
  assert.equal(e.ritmoPor100(600, 0), null)
  // La sesión sin distancia no entra en el ritmo medio
  assert.equal(e.ritmoMedio([x, s(HOY, { tipo: 74, activoSeg: 900 })]), 120)
})

test('pulso en reposo por semana', () => {
  const r = e.reposoPorSemana([{ fecha: '2026-12-14', bpm: 60 }, { fecha: '2026-12-15', bpm: 57 }, { fecha: '2026-12-22', bpm: 55 }], '2026-12-01', HOY)
  assert.deepEqual(r.map((x) => [x.inicio, x.bpm, x.enCurso]), [['2026-11-30', null, false], ['2026-12-07', null, false], ['2026-12-14', 59, false], ['2026-12-21', 55, true]])
})

test('descarga: recorre las páginas y rechaza lo que no cumple el contrato', async () => {
  const pedidas = []
  const r = await descargar({
    leerSesiones: async (p) => { pedidas.push(p); return { sesiones: [p.pagina], hayMas: p.pagina < 3 } },
    leerDiario: async () => ({ pasos: [], fcReposo: [], hayMas: false }),
  }, '2026-01-01', HOY)
  assert.deepEqual(r.sesiones, [1, 2, 3])
  assert.deepEqual(pedidas[2], { desde: '2026-01-01', hasta: HOY, pagina: 3 })
  await assert.rejects(descargar({ leerSesiones: async () => '<html>', leerDiario: async () => ({}) }, HOY, HOY))
})

test('descarga: tramos de 5 años como mucho, sin huecos ni solapes', async () => {
  assert.deepEqual(tramos('2015-01-01', HOY), [
    { desde: '2015-01-01', hasta: '2019-12-31' },
    { desde: '2020-01-01', hasta: '2024-12-31' },
    { desde: '2025-01-01', hasta: HOY },
  ])
  assert.deepEqual(tramos('2026-03-01', HOY), [{ desde: '2026-03-01', hasta: HOY }])
  const r = await descargar({
    leerSesiones: async (p) => ({ sesiones: [p.desde], hayMas: false }),
    leerDiario: async () => ({ pasos: [], fcReposo: [], hayMas: false }),
  }, '2015-01-01', HOY)
  assert.deepEqual(r.sesiones, ['2015-01-01', '2020-01-01', '2025-01-01'])
})

test('el ejemplo es determinista y cumple el contrato', async () => {
  const d = datosDeEjemplo(HOY)
  assert.deepEqual(d, datosDeEjemplo(HOY))
  const campos = ['origen', 'inicio', 'fin', 'desfaseSeg', 'fecha', 'tipo', 'titulo', 'etiqueta', 'duracionSeg', 'activoSeg',
    'distanciaM', 'kcalActivas', 'kcalTotales', 'fcMedia', 'fcMaxima', 'segmentos']
  for (const x of d.sesiones) {
    assert.deepEqual(Object.keys(x), campos)
    assert.ok(x.fecha <= HOY && x.distanciaM !== 0)
  }
  const actividades = new Set(d.sesiones.map(e.nombreActividad))
  for (const a of ['Natación en piscina', 'Senderismo', 'Fuerza', 'Pádel', 'Spinning', 'Entrenamiento libre']) assert.ok(actividades.has(a), a)
  const semanas = e.periodos(d.sesiones, 'semana', e.primeraFecha(d.sesiones), HOY)
  assert.ok(semanas.some((w) => w.entero && w.sesiones === 0) && semanas.some((w) => w.sesiones >= 4))
  const bajado = await descargar(apiDeEjemplo(HOY), '2000-01-01', HOY)
  assert.equal(bajado.sesiones.length, d.sesiones.length)
})

test('el service worker no guarda nada de ejercicio', () => {
  const de = (ruta) => seGuarda(new URL(ruta, 'https://api.myafiappdomain.com'))
  assert.equal(de('/api/ejercicio/sesiones?desde=2026-01-01'), false)
  assert.equal(de('/api/ejercicio/diario'), false)
  assert.equal(de('/api/habitos/definiciones'), true)
  assert.equal(seGuarda(new URL('https://otro.test/api/tareas')), false)
})

test('leyenda y tabla: por tiempo, de mayor a menor, con «Otras» al final', () => {
  const lista = [s(HOY, { etiqueta: 'A', duracionSeg: 600 }), s(HOY, { etiqueta: 'B', duracionSeg: 1200 }),
    s(HOY, { etiqueta: 'C', duracionSeg: 4000 }), s(HOY, { etiqueta: 'D', duracionSeg: 3000 })]
  // C y D sin color propio: juntas suman más que nadie y aun así van las últimas
  const serie = (x) => (['A', 'B'].includes(x.etiqueta) ? x.etiqueta : e.OTRAS)
  const r = e.porActividad(lista, serie)
  assert.deepEqual(r.map((a) => [a.actividad, a.duracionSeg]), [['B', 1200], ['A', 600], ['Otras', 7000]])
})

test('escala del pulso: ajustada a los datos, con margen y sin empezar en cero', () => {
  const e1 = escalaAjustada([54, null, 61, 58])
  assert.ok(e1.min > 0 && e1.min < 54 && e1.max > 61)
  assert.ok(e1.max - e1.min <= 20)
  assert.deepEqual([e1.marcas[0], e1.marcas.at(-1)], [e1.min, e1.max])
  assert.ok(e1.marcas.length >= 3 && e1.marcas.length <= 6 && e1.marcas.every(Number.isInteger))
  const plano = escalaAjustada([60, 60])
  assert.ok(plano.min < 60 && plano.max > 60)
  assert.equal(escalaAjustada([null, null]), null)
})

test('pulso: una semana sin dato es un hueco, no un cero', () => {
  const r = e.reposoPorSemana([{ fecha: '2026-12-01', bpm: 60 }, { fecha: '2026-12-15', bpm: 56 }, { fecha: '2026-12-22', bpm: 55 }], '2026-11-30', HOY)
  assert.deepEqual(r.map((x) => x.bpm), [60, null, 56, 55])
  assert.deepEqual(trozosLinea(r.map((x) => x.bpm)), [[0], [2, 3]])
  assert.ok(escalaAjustada(r.map((x) => x.bpm)).min > 40)
})

test('fechas del eje: ni se salen ni se pisan ni quedan cortadas al abrir', () => {
  for (const [n, paso, desde] of [[53, 12, 336], [53, 5, 0], [5, 48, 0], [13, 23, 40], [1, 48, 0]]) {
    let libre = desde
    for (const [, p] of [...etiquetasEje(n, paso, desde)].sort(([a], [b]) => a - b)) {
      const x0 = p.textAnchor === 'start' ? p.x : p.textAnchor === 'end' ? p.x - 44 : p.x - 22
      assert.ok(x0 >= libre && x0 + 44 <= n * paso + 0.001, `${n}/${paso}/${desde}`)
      libre = x0 + 44
    }
  }
})

test('«Ver más»: 8 y luego 8 más, sobre lo ya cargado, sin peticiones nuevas', async () => {
  let peticiones = 0
  const api = apiDeEjemplo(HOY)
  const contar = (f) => (p) => { peticiones++; return f(p) }
  const { sesiones } = await descargar({ leerSesiones: contar(api.leerSesiones), leerDiario: contar(api.leerDiario) }, '2025-01-01', HOY)
  const antes = peticiones
  const primero = e.recientes(sesiones, 8)
  const segundo = e.recientes(sesiones, 16)
  assert.deepEqual([primero.visibles.length, segundo.visibles.length, segundo.restantes], [8, 16, sesiones.length - 16])
  assert.equal(primero.visibles[0], sesiones.at(-1))
  assert.equal(peticiones, antes)
  // El componente no tiene por dónde pedir nada: no importa la API, la carga ni el hook
  const fuente = readFileSync(new URL('../src/components/ejercicio/Sesiones.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(fuente, /from '[^']*(api\/|hooks\/|carga)|fetch\(/)
})

// ── E3c ─────────────────────────────────────────────────────────────────────

test('el rango inicial de Ejercicio es 90 días', () => {
  assert.equal(v.leerRango(new URLSearchParams()), '90d')
  assert.equal(v.leerRango(new URLSearchParams('rango=todo')), 'todo')
  assert.equal(v.leerRango(new URLSearchParams('rango=x')), '90d')
})

test('el detalle cambia con el rango', () => {
  assert.deepEqual(['30d', '90d', '12m', 'todo'].map(v.agrupacionDetalle), ['sesion', 'semana', 'mes', 'mes'])
  assert.deepEqual(['30d', '90d', '12m', 'todo'].map(v.agrupacionResumen), ['semana', 'semana', 'mes', 'mes'])
})

test('agrupar por sesión, por semana y por mes', () => {
  const lista = [s('2026-12-10', { distanciaM: 500 }), s('2026-12-10'), s('2026-12-22'), s('2026-09-01')]
  const porSesion = v.datosEvolucion(lista, 'sesion', '2026-12-01', HOY)
  assert.deepEqual(porSesion.map((d) => [d.sesion.fecha, d.distanciaM, d.elegible]), [['2026-12-10', 500, true], ['2026-12-10', null, true], ['2026-12-22', null, true]])
  assert.equal(new Set(porSesion.map((d) => d.clave)).size, 3)
  const porSemana = v.datosEvolucion(lista, 'semana', '2026-12-07', HOY)
  assert.deepEqual(porSemana.map((d) => [d.clave, d.sesiones, d.elegible, d.enCurso]), [['2026-12-07', 2, true, false], ['2026-12-14', 0, true, false], ['2026-12-21', 1, false, true]])
  const porMes = v.datosEvolucion(lista, 'mes', '2026-11-01', HOY)
  assert.deepEqual(porMes.map((d) => [d.clave, d.sesiones, d.elegible]), [['2026-11-01', 0, true], ['2026-12-01', 3, false]])
})

test('mejor barra: empates, un solo dato, huecos, ceros y periodo en curso', () => {
  const d = (valor, elegible = true) => ({ valor, elegible })
  const r = v.mejores([d(3), d(5), d(null), d(5), d(9, false)])
  assert.deepEqual([[...r.indices], r.rotulo], [[1, 3], 3])
  const uno = v.mejores([d(4)])
  assert.deepEqual([[...uno.indices], uno.rotulo], [[0], 0])
  for (const nada of [[], [d(0), d(null)], [d(7, false)]]) assert.equal(v.mejores(nada).rotulo, null)
})

test('hasta 24 barras caben sin desplazamiento', () => {
  assert.ok(v.pasoBarra(250, 24) * 24 <= 250)
  assert.equal(v.pasoBarra(250, 40), 12)
  assert.equal(v.pasoBarra(1000, 3), 48)
})

test('ritmo: eje ajustado al rango real, con huecos en las sesiones sin distancia', () => {
  const ritmos = [182, null, 195, 188, null]
  const eje = escalaAjustada(ritmos)
  assert.ok(eje.min > 150 && eje.min < 182 && eje.max > 195 && eje.max < 230)
  assert.deepEqual(trozosLinea(ritmos), [[0], [2, 3]])
})

test('comparativas compactas: flechas con porcentaje', () => {
  const t = (sesiones, duracionSeg, distanciaM) => ({ sesiones, duracionSeg, distanciaM })
  const r = v.diferencias(t(3, 900, null), t(2, 1000, null))
  assert.deepEqual(r.map(([n2, c]) => [n2, v.flecha(c)]), [['Sesiones', '▲ 50 %'], ['Tiempo', '▼ 10 %']])
  assert.equal(v.flecha(e.cambio(2, 0)), '▲ (antes 0)')
  assert.equal(v.flecha(e.cambio(102, 100)), '= 2 %')
  assert.equal(v.flecha(e.cambio(null, 100)), '—')
})

test('comparación con la media de la actividad', () => {
  const nado = (fecha, extra) => s(fecha, { tipo: 74, ...extra })
  const x = nado('2026-12-01', { duracionSeg: 3600, distanciaM: 1500, activoSeg: 1800, fcMedia: 130 })
  const lista = [x, nado('2026-12-02', { duracionSeg: 1800, distanciaM: 500, activoSeg: 900, fcMedia: 120 }), nado('2026-12-03', { duracionSeg: 1800 })]
  const r = v.comparaConMedia(x, lista)
  assert.deepEqual(r.map((f) => [f.texto, f.valor, Math.round(f.media), v.flecha(f.cambio)]), [
    ['Duración', 3600, 2400, '▲ 50 %'], ['Distancia', 1500, 1000, '▲ 50 %'], ['Ritmo /100 m', 120, 135, '▼ 11 %'], ['Pulso medio', 130, 127, '= 2 %'],
  ])
  const fuerza = v.comparaConMedia(s(HOY), [s(HOY)])
  assert.deepEqual(fuerza.map((f) => [f.texto, v.flecha(f.cambio)]), [['Duración', '= 0 %'], ['Distancia', '—'], ['Pulso medio', '—']])
})

test('anterior y siguiente de la misma actividad, con la primera y la última', () => {
  const a = s('2026-10-01'), otra = s('2026-10-05', { tipo: 74 }), b = s('2026-11-01'), c = s('2026-12-01')
  const lista = [c, otra, a, b]
  assert.deepEqual(v.vecinas(lista, a), { anterior: null, siguiente: b })
  assert.deepEqual(v.vecinas(lista, b), { anterior: a, siguiente: c })
  assert.deepEqual(v.vecinas(lista, c), { anterior: b, siguiente: null })
  assert.deepEqual(v.vecinas(lista, otra), { anterior: null, siguiente: null })
})

test('la dirección de una sesión no lleva datos: van en el estado del historial', () => {
  const x = s('2026-12-20', { tipo: 0, etiqueta: 'Pádel' })
  const d = v.destinoSesion(x, '?pestana=actividad&rango=30d', 'm1')
  assert.equal(d.ruta, '/ejercicio/sesion')
  assert.doesNotMatch(d.ruta, /[?#]|\d|pádel/i)
  assert.deepEqual(d.state, { sesion: { origen: 'x', inicio: x.inicio }, busqueda: '?pestana=actividad&rango=30d', montaje: 'm1' })
  assert.equal(v.buscarSesion([s(HOY), x], d.state.sesion), x)
  assert.equal(v.buscarSesion([x], undefined), null)
  // El service worker solo guarda respuestas de la API: la pantalla de sesión, no
  assert.equal(seGuarda(new URL(d.ruta, 'https://app.test')), false)
  const sw = readFileSync(new URL('../src/sw.js', import.meta.url), 'utf8')
  assert.doesNotMatch(sw, /NavigationRoute|request\.mode/)
})

test('hora local de la sesión', () => {
  assert.equal(v.horaLocal({ inicio: '2026-06-01T17:30:00Z', desfaseSeg: 7200 }), '19:30')
  assert.equal(v.horaLocal({ inicio: '2026-06-01T17:30:00Z', desfaseSeg: null }), null)
})

test('tope del eje de barras: redondo, y los enteros pequeños tal cual', () => {
  assert.deepEqual([1, 3, 109, 173, 1175, 2900].map(topeBarras), [1, 3, 150, 200, 1500, 3000])
})

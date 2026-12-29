import test from 'node:test'
import assert from 'node:assert/strict'
import * as C from '../src/lib/myfood/calc.js'
import { nuevaVista } from '../src/lib/myfood/vistas.js'
import { barras, desviaciones, resumenHtml } from '../src/lib/myfood/resumen.js'

const HOY = '2026-12-28' // lunes
const n = (kcal, proteinas = 100) => [kcal, 60, 10, 200, 20, 25, proteinas, 3]
const objetivos = (desde, kcal) => [1, 2, 3, 4, 5, 6, 7].map((dia) => ({ desde, dia, kcal, proteinas: 120, hidratos: 230, grasas: 70, fibra: 30, saturadas: null, sal: 5 }))
const datos = (dias, { pesos = [], metas = objetivos('2026-01-01', 2000) } = {}) => C.preparar({
  hoy: HOY, generado: `${HOY}T10:00:00Z`, metaKg: 75, pesos, objetivos: metas, comidas: [],
  alimentos: [['Pan de prueba', 'pan de prueba', false, 2], ['<b>Queso</b>', 'queso', false, 2]],
  apuntes: dias.map(([f, kcal, p, a = 0]) => [f, 0, a, 100, ...n(kcal, p)]),
})
const pinta = (d, periodo = 'mes', ancla = HOY, macros = 'pct') => resumenHtml(d, { ...nuevaVista(HOY), periodo, ancla, macros }, HOY)
const mes = (desde, cuantos, kcal = 2000, p = 120) => Array.from({ length: cuantos }, (_, i) => [C.masDias(desde, i), kcal, p])
const lleno = datos([...mes('2026-11-01', 30, 1900, 110), ...mes('2026-12-01', 27, 2000, 120), [HOY, 987, 40]], { pesos: [['2026-12-02', 80], ['2026-12-20', 79]] })
const PERIODOS = ['semana', 'mes', 'trimestre', 'anio']

test('nunca enseña las comidas de un día y la estructura es siempre la misma', () => {
  for (const d of [lleno, datos([[HOY, 987, 40]]), datos([['2026-12-03', 2000, 100]]), datos([])]) {
    for (const periodo of PERIODOS) {
      for (const ancla of [HOY, '2026-09-15']) {
        const html = pinta(d, periodo, ancla)
        assert.doesNotMatch(html, /Desayuno|detalle|undefined|NaN|class="peso"/)
        for (const parte of ['mf-cifras', 'mf-res-grafica', 'mf-res-macros']) assert.match(html, new RegExp(parte))
        const [a, b] = C.rango(periodo, ancla)
        assert.equal(html.includes('mf-res-hoy'), a <= HOY && HOY <= b)
      }
    }
  }
})

test('mes completo: cifras sin hoy y comparadas con el anterior', () => {
  const html = pinta(lleno)
  assert.match(html, /Hoy, en curso: <b>987 de 2\.000 kcal/)
  assert.match(html, /2\.000 <span>kcal/)
  assert.match(html, /100 kcal más que en noviembre/)
  assert.match(html, /27 de 27/)
  assert.match(html, /100 % de los días; en noviembre, 100 %/)
  // la comparación en gramos sale en la vista g
  assert.match(pinta(lleno, 'mes', HOY, 'g'), /10 g más que en noviembre/)
  assert.match(html, /−1 <span>kg/)
})

test('con menos de 3 días en cualquiera de los dos periodos no se compara', () => {
  assert.doesNotMatch(pinta(datos([...mes('2026-11-01', 2), ...mes('2026-12-01', 10)])), /que en noviembre/)
  assert.doesNotMatch(pinta(datos([...mes('2026-11-01', 10), ...mes('2026-12-01', 2)])), /que en noviembre/)
  assert.match(pinta(datos([...mes('2026-11-01', 3), ...mes('2026-12-01', 3)])), /Igual que en noviembre/)
})

test('solo hoy: guiones, «Desde mañana», la barra de hoy y una línea al final', () => {
  const d = datos([[HOY, 987, 40]])
  for (const periodo of PERIODOS) {
    const html = pinta(d, periodo)
    assert.equal(html.match(/Desde mañana/g).length, 3, periodo)
    assert.equal(html.match(/mf-res-vacio/g).length, 1, periodo)
    assert.match(html, /en-curso-marca/, periodo)
    assert.doesNotMatch(html, /Lo que más aporta<\/h2>|Dentro \(/, periodo)
    assert.doesNotMatch(html, />0 (kcal|g)/, periodo)
  }
})

test('periodo pasado sin nada y peso con ninguno, uno o varios registros', () => {
  const html = pinta(datos([[HOY, 900, 40]]), 'mes', '2026-09-10')
  assert.equal(html.match(/No anotaste nada en este periodo/g).length, 1)
  assert.match(html, /Sin datos/)
  assert.doesNotMatch(html, /Desde mañana|mf-res-hoy|class="barra/)
  assert.match(pinta(datos([], { pesos: [['2026-12-09', 78.5]] })), /78,5 <span>kg<\/span><\/p><p class="gris">el 9 dic · meta 75 kg/)
  assert.match(pinta(datos([], { pesos: [['2026-12-09', 78], ['2026-12-20', 78.5]] })), /\+0,5 <span>kg/)
})

test('la gráfica: huecos sin marcas, objetivo solo en anotados y en hoy, y el objetivo de entonces', () => {
  const d = datos([['2026-12-02', 2000, 100], ['2026-12-20', 2300, 100]], { metas: [...objetivos('2026-01-01', 2000), ...objetivos('2026-12-15', 2500)] })
  const l = barras(d, 'mes', '2026-12-01', '2026-12-31', HOY)
  assert.equal(l.length, 31)
  assert.deepEqual(l.filter((b) => b.marca).map((b) => [b.desde.slice(8), b.marca]), [['02', 2000], ['20', 2500], ['28', 2500]])
  assert.equal(l[1].fuera, false)
  assert.equal(l[19].fuera, false) // 2.300 frente a 2.500: dentro del 10 %
  assert.equal(l.filter((b) => b.valor !== null).length, 2)
  assert.doesNotMatch(pinta(d), /class="nada"/)
})

test('semanas de lunes a domingo y meses: cada barra lleva a su periodo, con la misma media', () => {
  const semanas = barras(lleno, 'trimestre', '2026-10-01', '2026-12-31', HOY)
  assert.deepEqual([semanas[0].desde, semanas[0].hasta, semanas[1].desde], ['2026-10-01', '2026-10-04', '2026-10-05'])
  for (const b of semanas.filter((x) => x.valor !== null && !x.enCurso)) {
    const [a, z] = C.rango(b.abre.abre, b.abre.t)
    if (a >= '2026-10-01') assert.equal(b.valor, C.resumen(lleno, a, z, HOY).media('kcal'))
  }
  const meses = barras(lleno, 'anio', '2026-01-01', '2026-12-31', HOY)
  assert.equal(meses.length, 12)
  assert.equal(meses[11].valor, C.resumen(lleno, '2026-12-01', '2026-12-31', HOY).media('kcal'))
  assert.deepEqual(meses[10].abre, { abre: 'mes', t: '2026-11-01' })
})

test('desviaciones: hasta tres, de mayor a menor, y alimentos con hoy como en Alimentos', () => {
  const d = datos([['2026-12-01', 3000, 30, 1], ['2026-12-02', 3000, 30, 1], [HOY, 500, 10]])
  const { lista } = desviaciones(C.resumen(d, '2026-12-01', '2026-12-31', HOY))
  assert.equal(lista.length, 3)
  assert.deepEqual(lista.map((x) => x.cuanto), lista.map((x) => x.cuanto).toSorted((a, b) => b - a))
  const html = pinta(d)
  assert.match(html, /data-ver-alimento="queso"[^]*&lt;b&gt;Queso[^]*6\.000 kcal[^]*92 %/)
  assert.match(html, /data-ver-alimento="pan de prueba"/)
  assert.doesNotMatch(html, /<b>Queso/)
})

test('todo dentro, se dice', () => {
  const d = C.preparar({ hoy: HOY, generado: HOY, metaKg: null, pesos: [], comidas: [], objetivos: objetivos('2026-01-01', 2000),
    alimentos: [['A', 'a', false, 2]], apuntes: [['2026-12-01', 0, 0, 100, 2000, 70, 5, 230, 10, 30, 120, 3]] })
  assert.match(pinta(d), /Todo está dentro: calorías, proteínas, hidratos, grasas, azúcares añadidos, grasas saturadas, sal y fibra\./)
})

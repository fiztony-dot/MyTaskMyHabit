// Los resúmenes de Inicio, pintados de verdad (Vite carga el JSX) con datos inventados
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const ruta = (r) => fileURLToPath(new URL(`../node_modules/${r}`, import.meta.url))
let vite
const vistas = {}
let C, recuento, Router

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, plugins: [react()], logLevel: 'silent',
    appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true },
    ssr: { noExternal: ['react-router-dom', 'react-router'] },
    resolve: { alias: { 'react-router-dom': ruta('react-router-dom/dist/index.mjs'), 'react-router/dom': ruta('react-router/dist/development/dom-export.mjs'), 'react-router': ruta('react-router/dist/development/index.mjs') } },
    define: { 'import.meta.env.VITE_SUPABASE_URL': '"http://localhost"', 'import.meta.env.VITE_SUPABASE_ANON_KEY': '"prueba"' },
  })
  for (const n of ['Tareas', 'Habitos', 'Food', 'Ejercicio', 'Viajes'])
    vistas[n] = (await vite.ssrLoadModule(`/src/components/inicio/Resumen${n}.jsx`)).Vista
  C = await vite.ssrLoadModule('/src/lib/myfood/calc.js')
  Router = (await vite.ssrLoadModule('react-router-dom')).MemoryRouter
  recuento = (await vite.ssrLoadModule('/src/lib/viajes/recuento.js')).recuento
})
after(() => vite.close())

/** El texto que se lee, sin etiquetas. */
const texto = (nombre, props) => renderToStaticMarkup(createElement(Router, null, createElement(vistas[nombre], { reintentar() {}, actualizar() {}, ...props })))
  .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const carga = (datos) => ({ datos, fallo: null, cargando: false })

const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE') }
const anio = new Date().getFullYear()

test('cargando: ningún resumen enseña ceros', () => {
  for (const n of ['Tareas', 'Food', 'Ejercicio', 'Viajes']) assert.match(texto(n, { cargando: true }), /^Cargando/)
  assert.match(texto('Habitos', { cargando: true }), /^Cargando/)
})

test('error: aviso con Reintentar en cada resumen', () => {
  const fallo = new Error('prueba')
  for (const n of ['Tareas', 'Food', 'Ejercicio', 'Viajes'])
    assert.match(texto(n, { datos: null, fallo, cargando: false }), /Reintentar/, n)
  assert.match(texto('Habitos', { error: 'No se han podido cargar los hábitos.', cargando: false }), /hábitos.*Reintentar/)
})

test('sin datos: un texto breve, sin cifras', () => {
  assert.equal(texto('Tareas', carga([[], []])), 'No tienes tareas pendientes.')
  assert.equal(texto('Food', carga(null)), 'Todavía no ha llegado ningún envío del móvil.')
  assert.equal(texto('Ejercicio', carga({ p: { desde: dia(0), hasta: dia(6), dias: [] }, sesiones: [], deportes: {} })), 'Sin entrenamientos esta semana.')
  assert.equal(texto('Viajes', carga([])), 'Todavía no has añadido lugares.')
  assert.match(texto('Habitos', { habitos: [], definiciones: { categorias: [] }, hoy: dia(0), desde: dia(-30) }), /Todavía no hay datos/)
})

test('tareas: hoy y atrasadas, sin completadas ni bandeja, y las atrasadas delante', () => {
  const t = (id, n, extra = {}) => ({ id, titulo: `Tarea ${id}`, fecha_limite: dia(n), prioridad: 'MEDIA', ...extra })
  const tareas = [t(1, 0), t(2, -1), t(3, 0), t(4, 1), t(5, 2), t(6, 3), t(7, 9), t(8, 0, { esta_completada: true }), t(9, 0, { pendiente_clasificar: true })]
  const s = texto('Tareas', carga([tareas, []]))
  assert.match(s, /^2 para hoy y 1 atrasada Tarea 2 Ayer Tarea 1 Hoy/)
  assert.match(s, /Tarea 7/)
  assert.doesNotMatch(s, /Tarea [89]/)
  const muchas = Array.from({ length: 50 }, (_, i) => t(100 + i, 0))
  assert.equal(texto('Tareas', carga([muchas, []])).match(/Tarea \d+/g).length, 30)
})

test('MyFood: datos de otro día se dicen como tales', () => {
  const datos = (hoy) => C.preparar({
    app: 'MyFood-web', version: 1, hoy, generado: `${hoy}T15:00:00+01:00`,
    alimentos: [], apuntes: [], objetivos: [],
  })
  const viejo = datos(dia(-2))
  assert.match(texto('Food', carga(viejo)), /Datos del móvil del .*, no de hoy\./)
  assert.match(texto('Food', carga(viejo)), /Sin nada anotado ese día/)
  assert.doesNotMatch(texto('Food', carga(datos(C.diaEnCurso(datos(dia(0)))))), /no de hoy/)
})

test('ejercicio: entrenamientos y tiempo de la semana', () => {
  const dias = [0, 1, 2, 3, 4, 5, 6].map(dia)
  const sesiones = [{ fecha: dias[0], sp: 'a', durSeg: 1800 }, { fecha: dias[1], sp: 'a', durSeg: 3600 }, { fecha: dia(-1), sp: 'a', durSeg: 600 }]
  const s = texto('Ejercicio', carga({ p: { desde: dias[0], hasta: dias[6], dias }, sesiones, deportes: { a: { color: 'var(--rd-acento)' } } }))
  assert.match(s, /^2 entrenamientos esta semana, 1 h 30 min/)
})

test('viajes: ni países ni ciudades con fecha futura', () => {
  const l = (pais_codigo, nombre, a) => ({ pais_codigo, pais_nombre: pais_codigo, nombre, anio: a, tipo: 'ciudad' })
  const lugares = [l('PT', 'Uno', anio), l('PT', 'Dos', anio + 1), l('FR', 'Tres', null), l('JP', 'Cuatro', anio + 1)]
  assert.deepEqual(recuento(lugares), { paises: 2, ciudades: 2 })
  assert.deepEqual(recuento(lugares, anio + 5), { paises: 2, ciudades: 2 })
  assert.deepEqual(recuento(lugares, anio - 1), { paises: 1, ciudades: 1 })
  assert.match(texto('Viajes', carga(lugares)), /^2 países 2 ciudades Próximo: /)
})

test('próximo viaje: el futuro más cercano, con el detalle de fecha que haya', async () => {
  const { proximoOUltimo, cuandoEs } = await vite.ssrLoadModule('/src/lib/viajes/proximo.js')
  const l = (id, nombre, a, fecha_visita = null) => ({ id, nombre, anio: a, fecha_visita, tipo: 'ciudad' })
  const lugares = [l(1, 'Pasada', 2025), l(2, 'Lejana', 2029), l(3, 'Cercana', 2027, '2027-05-12'), l(4, 'Mes', 2027, '2027-08-01')]
  assert.equal(proximoOUltimo(lugares, '2026-06-15').lugar.nombre, 'Cercana')
  assert.equal(proximoOUltimo(lugares, '2027-06-15').lugar.nombre, 'Mes')
  assert.equal(proximoOUltimo([l(5, 'EsteMes', 2026, '2026-06-20')], '2026-06-15').proximo, true)
  assert.equal(cuandoEs(lugares[1]), '2029')
  assert.equal(cuandoEs(lugares[2]), '12 de mayo de 2027')
  assert.equal(cuandoEs(lugares[3]), 'agosto de 2027')
})

test('sin viajes futuros: el último añadido', async () => {
  const { proximoOUltimo } = await vite.ssrLoadModule('/src/lib/viajes/proximo.js')
  const l = (id, nombre, extra = {}) => ({ id, nombre, anio: 2020, tipo: 'ciudad', ...extra })
  assert.deepEqual(proximoOUltimo([l(2, 'Vieja', { created_at: '2026-01-01' }), l(1, 'Nueva', { created_at: '2026-03-01' })], '2026-06-15'), { proximo: false, lugar: l(1, 'Nueva', { created_at: '2026-03-01' }) })
  assert.equal(proximoOUltimo([l(1, 'A'), l(10, 'B'), l(9, 'C')], '2026-06-15').lugar.nombre, 'B')
  assert.equal(proximoOUltimo([], '2026-06-15'), null)
  assert.match(texto('Viajes', carga([{ ...l(1, 'Nueva'), pais_codigo: 'PT', pais_nombre: 'Portugal' }])), /Último añadido: Nueva$/)
})

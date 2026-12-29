// Los resúmenes de Inicio, pintados de verdad (Vite carga el JSX) con datos inventados
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

let vite
const vistas = {}
let C, recuento

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, plugins: [react()], logLevel: 'silent',
    appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true },
    define: { 'import.meta.env.VITE_SUPABASE_URL': '"http://localhost"', 'import.meta.env.VITE_SUPABASE_ANON_KEY': '"prueba"' },
  })
  for (const n of ['Tareas', 'Habitos', 'Food', 'Ejercicio', 'Viajes'])
    vistas[n] = (await vite.ssrLoadModule(`/src/components/inicio/Resumen${n}.jsx`)).Vista
  C = await vite.ssrLoadModule('/src/lib/myfood/calc.js')
  recuento = (await vite.ssrLoadModule('/src/lib/viajes/recuento.js')).recuento
})
after(() => vite.close())

/** El texto que se lee, sin etiquetas. */
const texto = (nombre, props) => renderToStaticMarkup(createElement(vistas[nombre], { reintentar() {}, actualizar() {}, ...props }))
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

test('tareas: hoy y atrasadas, sin completadas ni bandeja, máximo seis y las atrasadas delante', () => {
  const t = (id, n, extra = {}) => ({ id, titulo: `Tarea ${id}`, fecha_limite: dia(n), prioridad: 'MEDIA', ...extra })
  const tareas = [t(1, 0), t(2, -1), t(3, 0), t(4, 1), t(5, 2), t(6, 3), t(7, 9), t(8, 0, { esta_completada: true }), t(9, 0, { pendiente_clasificar: true })]
  const s = texto('Tareas', carga([tareas, []]))
  assert.match(s, /^2 para hoy y 1 atrasada Tarea 2 Ayer Tarea 1 Hoy/)
  assert.doesNotMatch(s, /Tarea [789]/)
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
  assert.equal(texto('Viajes', carga(lugares)), '2 países 2 ciudades')
})

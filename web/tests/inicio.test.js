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
let C, T, recuento, Router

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
  T = await vite.ssrLoadModule('/src/lib/tareasInicio.js')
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
  assert.equal(texto('Tareas', carga([[], []])), 'Nada pendiente para hoy ni mañana')
  assert.equal(texto('Food', carga(null)), 'Todavía no ha llegado ningún envío del móvil.')
  assert.equal(texto('Ejercicio', carga({ p: { desde: dia(0), hasta: dia(6), dias: [] }, sesiones: [], deportes: {} })), 'Sin entrenamientos esta semana.')
  assert.equal(texto('Viajes', carga([])), 'Todavía no has añadido lugares.')
  assert.match(texto('Habitos', { habitos: [], definiciones: { categorias: [] }, hoy: dia(0), desde: dia(-30) }), /Todavía no hay datos/)
})

const tarea = (id, fecha, extra = {}) => ({ id, titulo: `Tarea ${id}`, fecha_limite: fecha, prioridad: 'MEDIA', ...extra })
const resumen = (grupos) => grupos.map((g) => `${g.titulo}: ${g.tareas.map((t) => t.id).join(',')}`)

test('tareas: tres grupos por fecha y hora, nada posterior, sin completadas, bandeja ni sin fecha', () => {
  const tareas = [
    tarea(1, dia(0), { hora_limite: '18:00' }), tarea(2, dia(-1)), tarea(3, dia(0), { hora_limite: '09:30' }), tarea(4, dia(1)),
    tarea(5, dia(2)), tarea(6, dia(-9)), tarea(7, dia(40)), tarea(8, dia(0), { esta_completada: true }),
    tarea(9, dia(0), { pendiente_clasificar: true }), tarea(10, null),
  ]
  const s = texto('Tareas', carga([tareas, []]))
  assert.match(s, /^2 para hoy y 2 atrasadas Atrasadas Tarea 6 [\d/]+ Tarea 2 Ayer Hoy Tarea 3 09:30 Tarea 1 18:00 Mañana Tarea 4$/)
})

test('tareas: un grupo sin tareas no se muestra, y no hay tope de filas en los datos', () => {
  assert.equal(texto('Tareas', carga([[tarea(1, dia(1))], []])), 'Nada para hoy ni atrasado. Mañana Tarea 1')
  const muchas = Array.from({ length: 50 }, (_, i) => tarea(100 + i, dia(0)))
  const s = texto('Tareas', carga([muchas, []]))
  assert.equal(s.match(/Tarea \d+/g).length, 50)
  assert.doesNotMatch(s, /Atrasadas|Mañana/)
})

test('tareas: sin nada para estos días se dice en una frase', () => {
  assert.equal(texto('Tareas', carga([[tarea(1, dia(5)), tarea(2, null)], []])), 'Nada pendiente para hoy ni mañana')
})

test('tareas: «mañana» al cambiar de mes y de año', () => {
  const tareas = ['2027-01-31', '2027-02-01', '2027-02-02'].map((f, i) => tarea(i + 1, f))
  assert.deepEqual(resumen(T.agrupar(tareas, new Date(2027, 0, 31, 23, 50))), ['Hoy: 1', 'Mañana: 2'])
  const fin = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'].map((f, i) => tarea(i + 1, f))
  assert.deepEqual(resumen(T.agrupar(fin, new Date(2026, 11, 31, 12))), ['Atrasadas: 1', 'Hoy: 2', 'Mañana: 3'])
})

test('tareas: solo filas enteras, con sitio para «y N más»', () => {
  assert.equal(T.cuantasCaben([40, 80, 120], 120, 30), 3)
  assert.equal(T.cuantasCaben([40, 80, 120, 160], 130, 30), 2)
  assert.equal(T.cuantasCaben([], 100, 30), 0)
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
  assert.equal(texto('Viajes', carga(lugares)), '2 países 2 ciudades Último añadido: Uno')
})

test('futuro: por año, mes o día; hoy y este año sin fecha completa no lo son', async () => {
  const { esFuturo, avisoFuturo, visitados } = await vite.ssrLoadModule('/src/lib/viajes/recuento.js')
  const hoy = '2026-12-30'
  for (const f of [{ anio: 2027 }, { fecha_visita: '2027-01-01', anio: 2027 }, { fecha_visita: '2026-12-31', anio: 2026 }]) {
    assert.equal(esFuturo(f, hoy), true, JSON.stringify(f))
    assert.match(avisoFuturo(f, hoy), /solo van lugares visitados/)
  }
  for (const f of [{}, { anio: null }, { anio: 2026 }, { fecha_visita: '2026-12-30', anio: 2026 }, { fecha_visita: '2026-12-01', anio: 2026 }])
    assert.equal(avisoFuturo(f, hoy), null, JSON.stringify(f))
  assert.deepEqual(visitados([{ anio: anio + 1 }, { anio }]), [{ anio }])
})

test('último añadido: solo lugares visitados, el más reciente, y las ciudades antes que los países', async () => {
  const { ultimoAnadido } = await vite.ssrLoadModule('/src/lib/viajes/ultimo.js')
  const l = (id, nombre, extra = {}) => ({ id, nombre, tipo: 'ciudad', anio: 2020, ...extra })
  assert.equal(ultimoAnadido([l(2, 'Vieja', { creado_en: '2026-01-01' }), l(1, 'Nueva', { creado_en: '2026-03-01' }), l(3, 'Futura', { creado_en: '2026-05-01', anio: anio + 1 })]).nombre, 'Nueva')
  assert.equal(ultimoAnadido([l(1, 'A'), l(10, 'B'), l(9, 'C'), l(11, 'País', { tipo: 'pais' })]).nombre, 'B')
  assert.equal(ultimoAnadido([l(1, 'País', { tipo: 'pais' })]).nombre, 'País')
  assert.equal(ultimoAnadido([l(1, 'Futura', { anio: anio + 1 })]), null)
})

test('mapa de Inicio: Europa entera queda dentro y a la derecha del recuadro del mundo', async () => {
  const M = await vite.ssrLoadModule('/src/lib/viajes/miniMapa.js')
  const { europa } = M.proyecciones({ type: 'Sphere' })
  const { oeste, este, sur, norte } = M.EUROPA
  // Islandia, al oeste del encuadre, tampoco queda bajo el recuadro
  assert.ok(europa([-24, 65])[0] > M.RECUADRO.x + M.RECUADRO.ancho)
  for (let lon = oeste; lon <= este; lon += 5) for (let lat = sur; lat <= norte; lat += 4) {
    const [x, y] = europa([lon, lat])
    assert.ok(x > M.RECUADRO.x + M.RECUADRO.ancho && x < M.ANCHO && y > 0 && y < M.ALTO, `${lon},${lat}`)
  }
})


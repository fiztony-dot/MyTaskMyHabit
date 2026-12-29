// MyMoments: el bloque de Inicio, la sesión de OurMoments y lo que no debe guardarse. Todo inventado
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

let vite, Vista, api, sesion, seGuarda, Router, C, Inicio

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, plugins: [react()], logLevel: 'silent',
    appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true },
    ssr: { noExternal: ['react-router-dom', 'react-router'] },
    resolve: { alias: { 'react-router-dom': fileURLToPath(new URL('../node_modules/react-router-dom/dist/index.mjs', import.meta.url)), 'react-router/dom': fileURLToPath(new URL('../node_modules/react-router/dist/development/dom-export.mjs', import.meta.url)), 'react-router': fileURLToPath(new URL('../node_modules/react-router/dist/development/index.mjs', import.meta.url)) } },
    define: { 'import.meta.env.VITE_OURMOMENTS_URL': '"https://fotos.prueba"', 'import.meta.env.VITE_BACKEND_URL': '"https://api.prueba"' },
  })
  Vista = (await vite.ssrLoadModule('/src/components/inicio/ResumenMoments.jsx')).Vista
  api = (await vite.ssrLoadModule('/src/moments/api.js')).api
  sesion = await vite.ssrLoadModule('/src/moments/sesion.jsx')
  seGuarda = (await vite.ssrLoadModule('/src/lib/cacheApi.js')).seGuarda
  C = await vite.ssrLoadModule('/src/lib/carrusel.js')
  Inicio = await vite.ssrLoadModule('/src/moments/fotosInicio.js')
  Router = (await vite.ssrLoadModule('react-router-dom')).MemoryRouter
})
after(() => vite.close())

const pintar = (props) => renderToStaticMarkup(createElement(Router, null, createElement(Vista, { reintentar() {}, cargando: false, fallo: null, ...props })))

const inventada = (i, extra = {}) => ({ id: `f${i}`, coleccion: 'c1', resourceType: 'image', url: `https://fotos.prueba/g${i}`, thumbnailUrl: `https://fotos.prueba/m${i}`, slideshowUrl: `https://fotos.prueba/s${i}`, ...extra })
const fotos = (n) => Array.from({ length: n }, (_, i) => inventada(i))

test('Inicio sin sesión de OurMoments: texto breve y «Entrar», sin pedir nada', async (t) => {
  const s = pintar({ datos: null })
  assert.match(s, /Entra con tu usuario de OurMoments/)
  assert.match(s, /href="\/moments"[^>]*>Entrar</)
  globalThis.localStorage = { getItem: () => null, removeItem() {} }
  t.after(() => delete globalThis.localStorage)
  const pedida = t.mock.method(globalThis, 'fetch', async () => assert.fail('no se pide nada'))
  assert.equal(await Inicio.pedirFotos(), null)
  assert.equal(pedida.mock.callCount(), 0)
})

test('selección al azar: doce, sin vídeos ni repetidas, y distinta según el azar', () => {
  const todas = [...fotos(40), inventada(0), inventada(99, { resourceType: 'video' })]
  const a = C.elegir(todas, 12, () => 0.1)
  const b = C.elegir(todas, 12, () => 0.9)
  assert.equal(a.length, 12)
  assert.equal(new Set(a.map(C.claveDe)).size, 12)
  assert.notDeepEqual(a.map((f) => f.id), b.map((f) => f.id))
  assert.equal(C.elegir(todas, 100).length, 40)
  assert.ok(C.elegir(todas, 100).every((f) => f.id !== 'f99'))
})

const favorita = (id, extra = {}) => ({ photoId: id, albumId: 'al', url: `https://fotos.prueba/${id}`, thumbnailUrl: `https://fotos.prueba/${id}_thumb`, ...extra })

/** Sesión inventada y un servidor que da las favoritas según el token. */
function conSesion(t, coleccion, favoritas) {
  const sesion = { token: `t-${coleccion}`, user: { username: 'prueba' }, activeCollectionId: coleccion, collections: [{ id: 'c1', name: 'Una inventada' }, { id: 'c2', name: 'Otra inventada' }] }
  const pedidas = []
  globalThis.localStorage = { getItem: () => JSON.stringify(sesion), setItem() {}, removeItem() {} }
  t.after(() => { delete globalThis.localStorage; Inicio.olvidar() })
  t.mock.method(globalThis, 'fetch', async (url, o) => {
    pedidas.push(`${o.method} ${url.replace('https://fotos.prueba', '')} ${o.headers.Authorization}`)
    return Response.json(o.method === 'GET' ? favoritas[o.headers.Authorization.slice(-2)] : null)
  })
  const cambiar = (c) => Object.assign(sesion, { token: `t-${c}`, activeCollectionId: c })
  return { pedidas, cambiar }
}

test('solo favoritas, de entre todas, sin vídeos y con una sola llamada', async (t) => {
  const muchas = [...Array.from({ length: 50 }, (_, i) => favorita(`om/f${i}.jpg`)), favorita('om/v.mp4'), favorita('om/w.MOV')]
  const { pedidas } = conSesion(t, 'c1', { c1: muchas })
  t.mock.method(Math, 'random', () => 0.01)
  const { fotos } = await Inicio.pedirFotos()
  assert.deepEqual(pedidas, ['GET /highlights Bearer t-c1'])
  assert.equal(fotos.length, 12)
  assert.ok(fotos.every((f) => f.isHighlight && !/mp4|mov/i.test(f.id)))
  assert.ok(fotos.some((f) => Number(f.id.match(/f(\d+)/)[1]) > 11), 'no solo las primeras')
  assert.match(fotos[0].slideshowUrl, /\.jpg_slide$/, 'la de 1080, no el original')
})

test('al volver a Inicio no se repite la llamada, y empieza por la que se veía', async (t) => {
  const { pedidas } = conSesion(t, 'c1', { c1: Array.from({ length: 30 }, (_, i) => favorita(`om/f${i}`)) })
  assert.equal(Inicio.fotosGuardadas(), undefined)
  const { fotos } = await Inicio.pedirFotos()
  Inicio.viendo(fotos[3])
  const otra = Inicio.fotosGuardadas()
  await Inicio.pedirFotos()
  assert.equal(pedidas.length, 1)
  assert.equal(otra.fotos[0].id, fotos[3].id)
  assert.equal(new Set(otra.fotos.map((f) => f.id)).size, 12)
})

test('cambiar de colección: el carrusel la sigue; marcar una favorita obliga a volver a pedirlas', async (t) => {
  const { pedidas, cambiar } = conSesion(t, 'c1', { c1: [favorita('om/una')], c2: [favorita('om/dos')] })
  assert.deepEqual((await Inicio.pedirFotos()).fotos.map((f) => f.id), ['om/una'])
  cambiar('c2')
  assert.equal(Inicio.fotosGuardadas(), undefined)
  const salen = await Inicio.pedirFotos()
  assert.deepEqual(salen.fotos.map((f) => f.id), ['om/dos'])
  assert.equal(salen.coleccion, 'Otra inventada')
  await api.markHighlight('t-c2', 'om/tres', 'al')
  assert.equal(Inicio.fotosGuardadas(), undefined)
  assert.ok(!pedidas.some((p) => /random|activate|\/collections|\/library/.test(p)))
})

test('sin favoritas: se dice en qué colección, sin completar con otras', async (t) => {
  const { pedidas } = conSesion(t, 'c2', { c2: [] })
  const datos = await Inicio.pedirFotos()
  assert.equal(pintar({ datos }).replace(/<[^>]+>/g, ''), 'No hay favoritas en Otra inventada')
  assert.equal(pedidas.length, 1)
})

test('sesión caducada: se vuelve a pedir entrar', async (t) => {
  conSesion(t, 'c1', {})
  t.mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 401 }))
  assert.equal(await Inicio.pedirFotos(), null)
})

test('foto que falla: se salta, hacia delante y hacia atrás; si fallan todas no queda ninguna', () => {
  const l = fotos(3)
  const [a, b, c] = l.map(C.claveDe)
  assert.equal(C.paso(l, new Set([b]), a, 1), c)
  assert.equal(C.paso(l, new Set([b]), c, -1), a)
  assert.equal(C.paso(l, new Set(), c, 1), a)
  assert.equal(C.paso(l, new Set([a, b, c]), a, 1), null)
})

test('pausa: la detienen el botón o las flechas, el ratón encima, la pestaña oculta y reducir movimiento', () => {
  const libre = { pausada: false, encima: false, oculta: false, reducido: false }
  assert.equal(C.avanza(libre), true)
  for (const k of Object.keys(libre)) assert.equal(C.avanza({ ...libre, [k]: true }), false, k)
  assert.equal(C.CADA_MS, 8000)
})

test('Inicio con fotos: primero solo la que se ve, en tamaño de pase, con indicador mientras carga', () => {
  const s = pintar({ datos: { fotos: [inventada(0, { placeName: 'Lugar inventado', date: '2025-03-04T12:00:00Z' }), inventada(1), inventada(2)] } })
  assert.equal(s.match(/<img /g).length, 1)
  assert.match(s, /in-espera/)
  assert.doesNotMatch(s, /\/g\d/, 'nunca el original')
  assert.match(s, /class="in-pie">Lugar inventado · 4 de marzo de 2025</)
  assert.match(s, /aria-label="Pausar"/)
  assert.match(s, /href="\/moments\/foto\/0"/)
  assert.doesNotMatch(pintar({ datos: { fotos: fotos(2) } }), /in-pie/)
})

test('Inicio: cargando y error', () => {
  assert.match(pintar({ cargando: true }), /in-espera.*Cargando/)
  assert.match(pintar({ datos: null, fallo: new Error('prueba') }), /Reintentar/)
})

test('la API manda el token y un 401 se distingue de los demás fallos', async (t) => {
  const vistas = []
  let estado = 200
  t.mock.method(globalThis, 'fetch', async (url, opciones) => { vistas.push([url, opciones.headers.Authorization]); return new Response('{"memories":[]}', { status: estado }) })
  await api.memories('t-inventado')
  assert.deepEqual(vistas[0], ['https://fotos.prueba/library/memories', 'Bearer t-inventado'])
  estado = 401
  await assert.rejects(api.memories('t-inventado'), { status: 401 })
  estado = 500
  await assert.rejects(api.memories('t-inventado'), { status: 500 })
})

test('la sesión se guarda y se borra con su propia clave, sin contraseña', (t) => {
  const datos = new Map()
  globalThis.localStorage = { getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => datos.set(k, v), removeItem: (k) => datos.delete(k) }
  t.after(() => delete globalThis.localStorage)
  sesion.guardarSesion({ token: 't-inventado', user: { username: 'prueba' } })
  assert.deepEqual([...datos.keys()], ['mtmh_moments'])
  assert.doesNotMatch(datos.get('mtmh_moments'), /password|contrase/i)
  assert.equal(sesion.leerSesion().token, 't-inventado')
  sesion.guardarSesion(null)
  assert.equal(sesion.leerSesion(), null)
})

test('cerrar sesión en la PWA olvida la de MyMoments', () => {
  const s = readFileSync(new URL('../src/context/AuthContext.jsx', import.meta.url), 'utf8')
  assert.match(s.slice(s.indexOf('const logout')), /^[^]*?removeItem\(CLAVE_SESION\)[^]*?navigate\('\/login'/)
})

test('el service worker no guarda ni las fotos ni las respuestas de OurMoments', () => {
  assert.equal(seGuarda(new URL('https://fotos.prueba/library/memories')), false)
  assert.equal(seGuarda(new URL('https://fotos.prueba/foto.jpg')), false)
})

// MyMoments: el bloque de Inicio, la sesión de OurMoments y lo que no debe guardarse. Todo inventado
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

let vite, Vista, api, sesion, seGuarda, Router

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
  Router = (await vite.ssrLoadModule('react-router-dom')).MemoryRouter
})
after(() => vite.close())

const pintar = (props) => renderToStaticMarkup(createElement(Router, null, createElement(Vista, { reintentar() {}, cargando: false, fallo: null, ...props })))
const fotos = (n, desde = 0) => Array.from({ length: n }, (_, i) => ({ id: `f${desde + i}`, url: `https://fotos.prueba/g${desde + i}`, thumbnailUrl: `https://fotos.prueba/m${desde + i}` }))

test('Inicio sin sesión de OurMoments: texto breve y «Entrar»', () => {
  const s = pintar({ datos: null })
  assert.match(s, /Entra con tu usuario de OurMoments/)
  assert.match(s, /href="\/moments"[^>]*>Entrar</)
})

test('Inicio con recuerdos: hasta 5 miniaturas, con su año', () => {
  const s = pintar({ datos: [{ year: 2024, photos: fotos(3) }, { year: 2022, photos: fotos(6, 3) }] })
  assert.equal(s.match(/<img /g).length, 5)
  assert.match(s, /loading="lazy"/)
  assert.doesNotMatch(s, /\/g\d/, 'en Inicio solo van miniaturas')
  assert.equal(s.match(/<span>2022<\/span>/g).length, 2)
})

test('Inicio: sin recuerdos, cargando y error', () => {
  assert.match(pintar({ datos: [] }), /Sin recuerdos por hoy/)
  assert.match(pintar({ cargando: true }), /Cargando/)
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

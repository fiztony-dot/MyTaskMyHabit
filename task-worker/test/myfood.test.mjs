// MyFood a través de este Worker, contra index.js completo: sesión, dueño, caídas y caché. Datos inventados.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import worker from '../src/index.js'
import { handleMyFood } from '../src/myfood.js'

const SECRETO = 'secreto-de-prueba'
const USUARIOS = { yo: 1, otra: 2 }
let cambioDeClave = null

// Supabase de mentira: solo la tabla usuarios
globalThis.fetch = async (u) => {
  const url = new URL(u)
  assert.equal(url.hostname, 'supabase.test')
  const nombre = url.searchParams.get('username')?.replace('eq.', '')
  const id = USUARIOS[nombre]
  const filas = id ? [{ id, username: nombre, nombre_visible: nombre, password_changed_at: cambioDeClave }] : []
  return new Response(JSON.stringify(filas), { status: 200, headers: { 'Content-Type': 'application/json' } })
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
function token(sub, cambios = {}, secreto = SECRETO) {
  const base = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600, ...cambios })}`
  return `${base}.${createHmac('sha256', secreto).update(base).digest('base64url')}`
}

const pedidas = []
const entorno = (extra = {}) => ({
  JWT_SECRET: SECRETO, SUPABASE_URL: 'https://supabase.test', SUPABASE_SERVICE_ROLE_KEY: 'x', MYFOOD_USUARIO_ID: '1',
  MYFOOD: { fetch: async (r) => { pedidas.push(`${r.method} ${new URL(r.url).pathname}`); return Response.json({ app: 'MyFood-web' }) } },
  ...extra,
})
const pedir = (env, tok, ruta = '/api/myfood/datos', metodo = 'GET') =>
  worker.fetch(new Request(`https://api.test${ruta}`, { method: metodo, headers: tok ? { Authorization: `Bearer ${tok}` } : {} }), env, {})

test('sin sesión, caducada, falsa o de otro usuario no se pide nada a MyFood', async () => {
  pedidas.length = 0
  const env = entorno()
  const casos = [
    [null, 401], [token('yo', { exp: 1 }), 401], [token('yo', {}, 'otro-secreto'), 401], ['a.b.c', 401],
    [token('otra'), 403], [token('nadie'), 403],
  ]
  for (const [tok, estado] of casos) {
    const r = await pedir(env, tok)
    assert.equal(r.status, estado)
    assert.match(r.headers.get('Cache-Control'), /no-store/)
  }
  assert.equal((await pedir(entorno({ MYFOOD_USUARIO_ID: '' }), token('yo'))).status, 403)
  cambioDeClave = new Date(Date.now() + 60_000).toISOString()
  assert.equal((await pedir(env, token('yo'))).status, 401)
  cambioDeClave = null
  assert.deepEqual(pedidas, [])
})

test('el dueño recibe los datos sin caché', async () => {
  pedidas.length = 0
  const r = await pedir(entorno(), token('yo'))
  assert.equal(r.status, 200)
  assert.equal(r.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(await r.json(), { app: 'MyFood-web' })
  assert.deepEqual(pedidas, ['GET /datos'])
  assert.equal((await pedir(entorno(), token('yo'), '/api/myfood/enviar', 'POST')).status, 404)
  assert.equal((await pedir(entorno(), token('yo'), '/api/myfood/datos', 'DELETE')).status, 405)
})

test('si MyFood no responde, solo falla su sección y lo dice', async () => {
  const caidas = [
    { MYFOOD: { fetch: async () => { throw new Error('caído') } } },
    { MYFOOD: { fetch: async () => new Response('fallo', { status: 500 }) } },
    { MYFOOD: undefined },
  ]
  for (const extra of caidas) {
    const r = await pedir(entorno(extra), token('yo'))
    assert.equal(r.status, 502)
    assert.deepEqual(await r.json(), { error: 'MyFood no responde' })
  }
  const lenta = entorno({ MYFOOD: { fetch: () => new Promise(() => {}) } })
  const r = await handleMyFood(
    new Request('https://api.test/api/myfood/datos'), lenta,
    { requireAuth: async () => ({ user: { sub: 'yo' } }), resolveUser: async () => 1 }, 20,
  )
  assert.equal(r.status, 502)
})

test('auth/me dice quién ve MyFood', async () => {
  for (const [sub, ve] of [['yo', true], ['otra', false]]) {
    const r = await pedir(entorno(), token(sub), '/auth/me')
    assert.equal((await r.json()).user.myfood, ve)
  }
})

test('las correcciones: sin sesión o de otro usuario no se puede editar, cancelar ni deshacer', async () => {
  pedidas.length = 0
  const env = entorno()
  const casos = [['/api/myfood/correcciones', 'GET'], ['/api/myfood/correcciones', 'POST'], ['/api/myfood/correcciones/1', 'DELETE'], ['/api/myfood/correcciones/1/deshacer', 'POST']]
  for (const [ruta, metodo] of casos) {
    assert.equal((await pedir(env, null, ruta, metodo)).status, 401)
    assert.equal((await pedir(env, token('otra'), ruta, metodo)).status, 403)
  }
  assert.deepEqual(pedidas, [])
  for (const [ruta, metodo] of casos) assert.equal((await pedir(env, token('yo'), ruta, metodo)).status, 200)
  assert.deepEqual(pedidas, casos.map(([ruta, metodo]) => `${metodo} ${ruta.replace('/api/myfood', '')}`))
  // confirmar es cosa del móvil, no de la PWA
  assert.equal((await pedir(env, token('yo'), '/api/myfood/correcciones/1/confirmar', 'POST')).status, 404)
})

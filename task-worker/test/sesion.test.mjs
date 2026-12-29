// Comprobación de la sesión y claves de Supabase, contra index.js completo. Datos inventados.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac, webcrypto } from 'node:crypto'
import worker, { cabecerasSupabase, firmarRealtime } from '../src/index.js'

let supabase // lo que hace la base en cada caso
globalThis.fetch = async () => supabase()
const responde = (cuerpo, status = 200) => () => Response.json(cuerpo, { status })

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const ahora = () => Math.floor(Date.now() / 1000)
function token(iat = ahora()) {
  const base = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'yo', iat, exp: ahora() + 600 })}`
  return `${base}.${createHmac('sha256', 's').update(base).digest('base64url')}`
}
const env = { JWT_SECRET: 's', SUPABASE_URL: 'https://supabase.test', SUPABASE_SERVICE_ROLE_KEY: 'eyJx' }
const pedir = (tok, ruta = '/auth/me', metodo = 'GET', cuerpo) =>
  worker.fetch(new Request(`https://api.test${ruta}`, { method: metodo, body: cuerpo, headers: { Authorization: `Bearer ${tok}` } }), env, {})

test('si no se puede comprobar el cambio de contraseña: 503, nunca pasa ni cierra la sesión', async () => {
  const fallos = [
    () => { throw new Error('sin red') },
    responde({ message: 'caída' }, 500),
    () => new Response('<html>', { status: 200 }),
    responde({ raro: true }),
  ]
  for (const fallo of fallos) {
    supabase = fallo
    for (const [ruta, metodo] of [['/auth/me', 'GET'], ['/api/tareas', 'GET'], ['/auth/change-password', 'POST']]) {
      const r = await pedir(token(), ruta, metodo, metodo === 'POST' ? '{}' : undefined)
      assert.equal(r.status, 503, ruta)
      assert.equal(r.headers.get('X-Sesion'), 'no-comprobada')
      assert.equal((await r.json()).codigo, 'sesion_no_comprobada')
    }
  }
})

test('comprobado: pasa la sesión vigente y se rechaza la anterior al cambio', async () => {
  const fila = (password_changed_at) => responde([{ id: 1, username: 'yo', password_changed_at }])
  supabase = fila(null)
  assert.equal((await pedir(token())).status, 200)
  supabase = fila(new Date().toISOString())
  assert.equal((await pedir(token(ahora() - 100))).status, 401)
})

test('las claves nuevas de Supabase solo van en apikey', () => {
  assert.deepEqual(cabecerasSupabase({ SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x' }), { apikey: 'sb_secret_x' })
  assert.equal(cabecerasSupabase(env).Authorization, 'Bearer eyJx')
})

test('el token de Realtime se firma con la clave propia ES256 si está', async () => {
  const par = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const jwk = { ...(await webcrypto.subtle.exportKey('jwk', par.privateKey)), kid: 'k1' }
  const [c, p, f] = (await firmarRealtime({ sub: '1' }, { SUPABASE_SIGNING_JWK: JSON.stringify(jwk) })).split('.')
  assert.deepEqual(JSON.parse(Buffer.from(c, 'base64url')), { alg: 'ES256', typ: 'JWT', kid: 'k1' })
  assert.ok(await webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, par.publicKey, Buffer.from(f, 'base64url'), Buffer.from(`${c}.${p}`)))
})

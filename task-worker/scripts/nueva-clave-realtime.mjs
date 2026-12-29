/**
 * Clave ES256 propia para firmar los tokens de Realtime, antes de retirar el secreto antiguo de
 * Supabase. La deja en el portapapeles para importarla allí y, cuando confirmes que ya es la
 * clave en uso, la guarda como secreto SUPABASE_SIGNING_JWK. No la muestra ni la escribe en disco.
 *
 *   cd task-worker
 *   node scripts/nueva-clave-realtime.mjs
 */
import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

const carpeta = fileURLToPath(new URL('..', import.meta.url))
const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const jwk = {
  ...(await crypto.subtle.exportKey('jwk', par.privateKey)),
  kid: crypto.randomUUID(), alg: 'ES256', use: 'sig', key_ops: ['sign', 'verify'],
}
const texto = JSON.stringify(jwk)
if (spawnSync('clip', { input: texto, shell: true }).status !== 0) throw new Error('No he podido usar el portapapeles')

console.log('La clave privada está en el portapapeles.')
console.log('En Supabase → Project Settings → JWT Keys: crea la clave «standby» importando esta clave privada (ES256)')
console.log('y pulsa «Rotate keys» para que pase a ser la clave en uso.')
const teclado = createInterface({ input: process.stdin, output: process.stdout })
const respuesta = await teclado.question('Cuando figure como clave en uso, escribe SI y pulsa Intro: ')
teclado.close()
spawnSync('clip', { input: '', shell: true })
if (respuesta.trim().toUpperCase() !== 'SI') {
  console.log('No he guardado nada en el Worker.')
  process.exit(1)
}
const r = spawnSync('npx wrangler secret put SUPABASE_SIGNING_JWK', { cwd: carpeta, shell: true, input: texto, stdio: ['pipe', 'inherit', 'inherit'] })
process.exit(r.status ?? 1)

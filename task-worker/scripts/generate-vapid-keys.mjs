/**
 * Crea las claves VAPID de las notificaciones push y las deja puestas, sin copiar nada a mano:
 * guarda la privada como secreto VAPID_PRIVATE_KEY_JWK (no se muestra), escribe la pública en
 * wrangler.toml y despliega.
 *
 *   cd task-worker
 *   node scripts/generate-vapid-keys.mjs
 *
 * Si ya hay clave pública no hace nada: cambiarla anula las suscripciones existentes.
 * Para cambiarla a propósito: añade --renovar.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const carpeta = fileURLToPath(new URL('..', import.meta.url))
const toml = fileURLToPath(new URL('../wrangler.toml', import.meta.url))
const texto = readFileSync(toml, 'utf8')
const linea = /^(VAPID_PUBLIC_KEY\s*=\s*)"([^"]*)"/m
const actual = texto.match(linea)
if (!actual) throw new Error('No encuentro VAPID_PUBLIC_KEY en wrangler.toml')
if (actual[2] && !process.argv.includes('--renovar')) {
  console.log('Ya hay clave pública en wrangler.toml. No cambio nada (usa --renovar para sustituirla).')
  process.exit(0)
}

const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const privada = JSON.stringify(await crypto.subtle.exportKey('jwk', par.privateKey))
const publica = Buffer.from(await crypto.subtle.exportKey('raw', par.publicKey)).toString('base64url')

const wrangler = (args, input) => {
  const r = spawnSync(`npx wrangler ${args}`, { cwd: carpeta, shell: true, input, stdio: [input ? 'pipe' : 'inherit', 'inherit', 'inherit'] })
  if (r.status !== 0) throw new Error(`Ha fallado «wrangler ${args}». No se ha completado: vuelve a ejecutar el script.`)
}

wrangler('secret put VAPID_PRIVATE_KEY_JWK', privada)
writeFileSync(toml, texto.replace(linea, `$1"${publica}"`))
wrangler('deploy')
console.log('\nListo. Falta guardar la clave pública (no es secreta) en el repositorio:')
console.log('  git add task-worker/wrangler.toml; git commit -m "Clave pública VAPID"')

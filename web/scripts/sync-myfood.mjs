// Copia en la PWA las cuentas y las pantallas de MyFood, que tienen su único origen en el proyecto MyFood:
//   node scripts/sync-myfood.mjs [ruta del proyecto MyFood]
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

export const FICHEROS = [
  ['web/publico/calc.js', 'src/lib/myfood/calc.js'],
  ['web/publico/vistas.js', 'src/lib/myfood/vistas.js'],
  ['web/pruebas/paridad.json', 'tests/myfood-paridad.json'],
]
export const WEB = fileURLToPath(new URL('../', import.meta.url))
export const ORIGEN = process.argv[2] && process.argv[1]?.endsWith('sync-myfood.mjs') ? resolve(process.argv[2]) : resolve(WEB, '../../myfood')

const AVISO = '// COPIA GENERADA por scripts/sync-myfood.mjs desde el proyecto MyFood. No editar aquí.\n'
export const contenido = (origen, destino) => {
  const t = readFileSync(resolve(ORIGEN, origen), 'utf8').replaceAll('\r\n', '\n')
  return destino.endsWith('.js') ? AVISO + t : t
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (!existsSync(ORIGEN)) throw new Error(`No está el proyecto MyFood en ${ORIGEN}`)
  for (const [origen, destino] of FICHEROS) writeFileSync(resolve(WEB, destino), contenido(origen, destino))
  console.log('Copiados', FICHEROS.length, 'ficheros desde', ORIGEN)
}

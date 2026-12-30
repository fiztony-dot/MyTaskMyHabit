import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PALETAS, leerTema } from '../src/lib/paletas.js'

const src = fileURLToPath(new URL('../src/', import.meta.url))
const TOKENS = 'styles/tokens-rediseno.css'
const tokens = readFileSync(src + TOKENS, 'utf8').replaceAll('\r\n', '\n')

/** Las variables --pal-* del bloque de una paleta. */
function paleta(id) {
  const inicio = tokens.indexOf(`[data-paleta="${id}"]`)
  assert.ok(inicio >= 0, `falta la paleta ${id}`)
  const bloque = tokens.slice(tokens.indexOf('{', inicio), tokens.indexOf('}', inicio))
  return Object.fromEntries([...bloque.matchAll(/--pal-([\w-]+):\s*(#[0-9A-F]{6});/gi)].map((m) => [m[1], m[2]]))
}

function contraste(a, b) {
  const luz = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

test('las cinco paletas definen todas las variables y se leen bien', () => {
  const todas = Object.keys(paleta('papel'))
  assert.equal(todas.length, 22)
  assert.equal(PALETAS.length, 5)
  for (const { id } of PALETAS) {
    const p = paleta(id)
    assert.deepEqual(Object.keys(p), todas, id)
    for (const [texto, fondo] of [['ink', 'paper'], ['muted', 'paper'], ['accText', 'accSoft']]) {
      assert.ok(contraste(p[texto], p[fondo]) >= 4.5, `${id}: ${texto} sobre ${fondo}`)
    }
  }
})

test('toda variable --pal-* usada existe', () => {
  const definidas = new Set(Object.keys(paleta('papel')))
  for (const m of tokens.matchAll(/var\(--pal-([\w-]+)\)/g)) assert.ok(definidas.has(m[1]), m[1])
})

// Excepciones justificadas: ninguna dentro de src/. index.html (theme-color) y el manifest quedan fuera de src/
const EXCEPCIONES = [TOKENS]

test('no hay colores fijos fuera de tokens-rediseno.css', () => {
  const fijo = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(?:rgba?|hsla?)\(|(?:color|background|fill|stroke|border(?:-[a-z]+)?)\s*:\s*['"]?(?:white|black|red|green|blue|gr[ae]y|orange|yellow)\b/i
  const fallos = []
  for (const nombre of readdirSync(src, { recursive: true })) {
    const ruta = String(nombre).replaceAll('\\', '/')
    if (!/\.(css|js|jsx)$/.test(ruta) || EXCEPCIONES.includes(ruta)) continue
    readFileSync(src + ruta, 'utf8').split('\n').forEach((linea, i) => {
      if (fijo.test(linea)) fallos.push(`${ruta}:${i + 1}`)
    })
  }
  assert.deepEqual(fallos, [])
})

test('sin nada guardado, con valores raros o sin almacenamiento: Papel y claro', () => {
  const inicial = { paleta: 'papel', oscuro: false }
  const con = (datos) => ({ getItem: (k) => datos[k] ?? null })
  assert.deepEqual(leerTema(con({})), inicial)
  assert.deepEqual(leerTema(con({ mtmh_theme: 'auto', mtmh_paleta: 'x' })), inicial)
  assert.deepEqual(leerTema({ getItem: () => { throw new Error('bloqueado') } }), inicial)
  assert.deepEqual(leerTema(con({ mtmh_theme: 'dark' })), { paleta: 'papel', oscuro: true })
  assert.deepEqual(leerTema(con({ mtmh_theme: 'light', mtmh_paleta: 'cielo' })), { paleta: 'cielo', oscuro: false })
})

test('el país visitado del mapa de Inicio se distingue del no visitado en las cinco paletas y en oscuro', () => {
  const mezcla = (a, b, parte) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * parte + parseInt(b.slice(i, i + 2), 16) * (1 - parte)).toString(16).padStart(2, '0')).join('')
  assert.match(tokens, /--mapa-visitado: color-mix\(in srgb, var\(--pal-acc\) 55%, var\(--pal-ink\)\);/)
  for (const { id } of PALETAS) {
    const p = paleta(id)
    assert.ok(contraste(mezcla(p.acc, p.ink, 0.55), p.block) >= 3, `${id}: visitado sobre pendiente`)
  }
  const oscuro = tokens.slice(tokens.indexOf(':root[data-theme="dark"]'))
  const color = (n) => oscuro.match(new RegExp(`--mapa-${n}: (#[0-9A-F]{6});`, 'i'))[1]
  assert.ok(contraste(color('visitado'), color('pendiente')) >= 3, 'oscuro')
})

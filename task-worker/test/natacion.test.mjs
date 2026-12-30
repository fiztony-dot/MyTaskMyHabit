// Pegar una sesión en la bitácora de natación. Todos los datos son inventados; Supabase, simulado.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import worker from '../src/index.js'
import { reconocer, MAX_TEXTO } from '../src/natacion.js'

const env = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'clave-falsa', JWT_SECRET: 'secreto-de-prueba' }
const USUARIOS = { ana: 1, beto: 2 }
const TEXTO = `Sesión: 40
Fecha: 05/01/2027
Vueltas: 40
Ciclos: 500
Ciclos por largo: 12,50
Movimientos de brazo por largo: 25,0
Metros por ciclo: 2,00
SWOLF: 50
Cadencia media: 22
Cadencia máx: 30
Ritmo medio: 2'30"
Ritmo óptimo: 2'05"
TE aeróbico: —
Enfoque: texto libre (1.000 m)
Observaciones: texto libre`
const AHORA = Date.parse('2027-01-06T10:00:00Z')

let bd, escrituras, registrado
beforeEach((t) => {
  t.mock.timers.enable({ apis: ['Date'], now: AHORA })
  bd = { ejercicio_sesiones: [], ejercicio_natacion_bitacora: [] }
  escrituras = []
  registrado = []
  t.mock.method(console, 'error', (...a) => registrado.push(a.join(' ')))
  t.mock.method(console, 'log', (...a) => registrado.push(a.join(' ')))
  t.mock.method(globalThis, 'fetch', falso)
})

// Entiende los filtros eq. e is.null y el orden ascendente
async function falso(entrada, init = {}) {
  const url = new URL(entrada)
  const tabla = url.pathname.replace('/rest/v1/', '')
  const q = url.searchParams
  if (tabla === 'usuarios') {
    if (q.get('select') === 'password_changed_at') return Response.json([{ password_changed_at: null }])
    const id = USUARIOS[q.get('username').slice(3)]
    return Response.json(id ? [{ id }] : [])
  }
  const filtros = [...q].filter(([k]) => !['select', 'order', 'limit', 'offset'].includes(k))
  const suyas = bd[tabla].filter((f) => filtros.every(([k, v]) => (v === 'is.null' ? f[k] == null : `eq.${f[k]}` === v)))
  const metodo = init.method ?? 'GET'
  if (metodo === 'GET') {
    const orden = (q.get('order') ?? '').split(',')[0].split('.')[0]
    if (orden) suyas.sort((a, b) => (a[orden] < b[orden] ? -1 : 1))
    return Response.json(suyas)
  }
  const cuerpo = JSON.parse(init.body)
  escrituras.push({ metodo, cuerpo })
  if (metodo === 'PATCH') suyas.forEach((f) => Object.assign(f, cuerpo))
  else bd[tabla].push(cuerpo)
  return Response.json([])
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
function token(sub) {
  const cuerpo = `${b64({ alg: 'HS256' })}.${b64({ sub, iat: AHORA / 1000, exp: AHORA / 1000 + 600 })}`
  return `${cuerpo}.${createHmac('sha256', env.JWT_SECRET).update(cuerpo).digest('base64url')}`
}
async function pegar(texto, guardar = false, usuario = 'ana') {
  const res = await worker.fetch(new Request('https://w.test/api/ejercicio/natacion', {
    method: 'POST', headers: usuario ? { Authorization: `Bearer ${token(usuario)}` } : {},
    body: JSON.stringify({ texto, guardar, usuario_id: 2 }),
  }), env, {})
  return { status: res.status, cache: res.headers.get('Cache-Control'), body: await res.json() }
}
const nado = (inicio, extra = {}) => ({ usuario_id: 1, fecha: '2027-01-05', tipo: 74, etiqueta: null, eliminado_en: null,
  inicio, desfase_seg: 3600, duracion_seg: 1800, activo_seg: 1500, distancia_m: 1000, ...extra })
const campo = (r, nombre) => r.body.campos.find((c) => c.nombre === nombre)

test('reconoce la plantilla entera; «—» es sin dato', () => {
  const r = reconocer(TEXTO, AHORA)
  assert.deepEqual([r.numero, r.fecha, r.errores, r.noEntendidos], [40, '2027-01-05', [], []])
  assert.deepEqual(r.datos, {
    largos: 40, ciclos: 500, ciclos_por_largo: 12.5, mov_brazo_por_largo: 25, m_por_ciclo: 2, swolf: 50,
    cadencia_media: 22, cadencia_max: 30, ritmo_medio_seg_100m: 150, mejor_ritmo_seg_100m: 125, te_aerobico: null,
    enfoque: 'texto libre (1.000 m)', observaciones: 'texto libre',
  })
})

test('comillas del teléfono, miles, varias líneas de observaciones y lo que no se entiende', () => {
  const r = reconocer('Sesión: #7\nFecha: 5/1/2027\nCiclos: 1.200\nRitmo medio: 2’30”\nSWOLF: muchos\nColor: azul\nSWOLF: 40\nObservaciones: una\notra: con dos puntos', AHORA)
  assert.deepEqual(r.datos, { ciclos: 1200, ritmo_medio_seg_100m: 150, observaciones: 'una\notra: con dos puntos' })
  assert.deepEqual(r.noEntendidos, ['SWOLF: muchos', 'Color: azul', 'SWOLF: 40'])
})

test('sin número, con fecha imposible o futura o sin datos, no se puede guardar', async () => {
  for (const texto of ['Fecha: 05/01/2027\nSWOLF: 40', 'Sesión: 1\nFecha: 31/02/2027\nSWOLF: 40',
    'Sesión: 1\nFecha: 05/02/2027\nSWOLF: 40', 'Sesión: 1\nFecha: 05/01/2027']) {
    assert.ok((await pegar(texto)).body.errores.length, texto)
    assert.equal((await pegar(texto, true)).status, 400, texto)
  }
  assert.equal(escrituras.length, 0)
})

test('la vista previa enseña la sesión del reloj y no guarda', async () => {
  bd.ejercicio_sesiones.push(nado('2027-01-05T07:00:00+00:00'), nado('2027-01-05T06:00:00+00:00', { tipo: 56 }))
  const r = await pegar(TEXTO)
  assert.deepEqual([r.status, r.cache, r.body.guardado, r.body.existe], [200, 'no-store', false, false])
  assert.deepEqual(r.body.sesion, { inicio: '2027-01-05T07:00:00+00:00', desfaseSeg: 3600, duracionSeg: 1800, activoSeg: 1500, distanciaM: 1000 })
  assert.deepEqual([campo(r, 'Ritmo medio').valor, campo(r, 'Brazadas por largo').valor, campo(r, 'TE aeróbico').valor], ['2:30 /100 m', '12,5', null])
  assert.equal(escrituras.length, 0)
})

test('confirmar guarda con el usuario del token; repetir corrige sin duplicar ni tocar lo del reloj', async () => {
  assert.equal((await pegar(TEXTO, true)).body.guardado, true)
  const [fila] = bd.ejercicio_natacion_bitacora
  assert.deepEqual([fila.usuario_id, fila.numero, fila.fecha, fila.swolf], [1, 40, '2027-01-05', 50])
  Object.assign(fila, { distancia_m: 1000, tiempo_seg: 1500, pulso_medio: 120, kcal: 200 })

  const otra = TEXTO.replace('SWOLF: 50', 'SWOLF: 48')
  const previa = await pegar(otra)
  assert.equal(previa.body.existe, true)
  assert.match(previa.body.avisos[0], /ya está guardada/)
  assert.deepEqual([campo(previa, 'SWOLF').antes, campo(previa, 'SWOLF').cambia, campo(previa, 'Brazadas').cambia], ['50', true, false])
  await pegar(otra, true)
  assert.equal(bd.ejercicio_natacion_bitacora.length, 1)
  assert.deepEqual([fila.swolf, fila.distancia_m, fila.tiempo_seg, fila.pulso_medio, fila.kcal], [48, 1000, 1500, 120, 200])
  for (const col of ['distancia_m', 'tiempo_seg', 'pulso_medio', 'kcal']) assert.ok(!Object.hasOwn(escrituras.at(-1).cuerpo, col), col)
})

test('varias el mismo día se unen por orden; sin reloj se guarda igual', async () => {
  bd.ejercicio_sesiones.push(nado('2027-01-05T18:00:00+00:00', { distancia_m: 500 }), nado('2027-01-05T07:00:00+00:00'))
  bd.ejercicio_natacion_bitacora.push({ usuario_id: 1, numero: 39, fecha: '2027-01-05' })
  assert.equal((await pegar(TEXTO)).body.sesion.distanciaM, 500)
  bd.ejercicio_sesiones = []
  const sin = await pegar(TEXTO, true)
  assert.deepEqual([sin.body.sesion, sin.body.guardado], [null, true])
  assert.ok(sin.body.avisos.some((a) => a.includes('cuando llegue')))
})

test('otro usuario no ve ni corrige la sesión; sin token, 401; demasiado texto, 413', async () => {
  await pegar(TEXTO, true)
  assert.equal((await pegar(TEXTO, false, 'beto')).body.existe, false)
  assert.equal((await pegar(TEXTO, false, null)).status, 401)
  assert.equal((await pegar('a'.repeat(MAX_TEXTO + 1))).status, 413)
})

test('en los logs no va nada del texto', async () => {
  await pegar(TEXTO, true)
  assert.deepEqual(registrado, ['[ejercicio] Bitácora guardada, campos: 13'])
})

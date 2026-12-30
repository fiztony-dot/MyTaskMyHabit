// Pruebas de los endpoints de Ejercicio. Todos los datos son inventados.
// Se prueba el Worker entero (autenticación incluida) sustituyendo `fetch` por un
// Supabase simulado. OJO: `aplicar()` es un MODELO de ejercicio_aplicar_cambios;
// el SQL real no se ejecuta aquí. Al final se comprueba que el fichero SQL y el
// Worker usan las mismas columnas.
// Ejecutar desde task-worker/:  npm test
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import worker from '../src/index.js'
import { validarOp, MAX_OPS, MAX_BYTES, MAX_SEGMENTOS, BITACORA } from '../src/ejercicio.js'

const env = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'clave-falsa', JWT_SECRET: 'secreto-de-prueba' }
const USUARIOS = { ana: 1, beto: 2 }
const TABLAS = {
  sesion: ['ejercicio_sesiones', ['usuario_id', 'origen', 'inicio']],
  pasos: ['ejercicio_pasos_diarios', ['usuario_id', 'fecha']],
  fcReposo: ['ejercicio_fc_reposo', ['usuario_id', 'fecha']],
}

let bd, llamadas, fallo, registrado
beforeEach((t) => {
  bd = { ejercicio_sesiones: [], ejercicio_pasos_diarios: [], ejercicio_fc_reposo: [],
    ejercicio_natacion_bitacora: [] }
  llamadas = []
  fallo = null
  registrado = []
  t.mock.method(console, 'error', (...a) => registrado.push(a.join(' ')))
  t.mock.method(console, 'log', (...a) => registrado.push(a.join(' ')))
  t.mock.method(globalThis, 'fetch', supabaseFalso)
})

function aplicar({ p_usuario_id, p_ops }) {
  const res = { aplicadas: 0, ignoradas: 0, rechazadas: [] }
  for (const op of p_ops) {
    const [tabla, clave] = TABLAS[op.tipo]
    const fila = { ...op.datos, usuario_id: p_usuario_id, cliente_en: op.cliente_en,
      eliminado_en: op.eliminada ? op.cliente_en : null }
    const i = bd[tabla].findIndex((f) => clave.every((c) => f[c] === fila[c]))
    const vieja = bd[tabla][i]
    if (vieja && (fila.cliente_en < vieja.cliente_en || JSON.stringify(vieja) === JSON.stringify(fila))) res.ignoradas++
    else { if (vieja) bd[tabla][i] = fila; else bd[tabla].push(fila); res.aplicadas++ }
  }
  return res
}

async function supabaseFalso(entrada, init = {}) {
  const url = new URL(entrada)
  const tabla = url.pathname.replace('/rest/v1/', '')
  const q = url.searchParams
  if (tabla === 'usuarios') {
    const nombre = q.get('username').slice(3)
    if (q.get('select') === 'password_changed_at') return Response.json([{ password_changed_at: null }])
    return Response.json(USUARIOS[nombre] ? [{ id: USUARIOS[nombre] }] : [])
  }
  llamadas.push({ tabla, url, body: init.body && JSON.parse(init.body) })
  if (fallo) return new Response(fallo, { status: 500 })
  if (tabla === 'rpc/ejercicio_aplicar_cambios') return Response.json(aplicar(JSON.parse(init.body)))

  const filtros = [...q].filter(([k]) => !['select', 'order', 'limit', 'offset'].includes(k))
  let filas = bd[tabla].filter((f) => filtros.every(([col, cond]) => {
    const [op, ...resto] = cond.split('.')
    const v = resto.join('.')
    if (op === 'eq') return String(f[col]) === v
    if (op === 'is') return f[col] === null
    return op === 'gte' ? f[col] >= v : f[col] <= v
  }))
  const orden = q.get('order').split(',').map((o) => o.split('.')[0])
  filas.sort((a, b) => orden.reduce((r, c) => r || (a[c] > b[c]) - (a[c] < b[c]), 0))
  const desde = Number(q.get('offset'))
  const columnas = q.get('select').split(',')
  return Response.json(filas.slice(desde, desde + Number(q.get('limit')))
    .map((f) => Object.fromEntries(columnas.map((c) => [c, f[c] ?? null]))))
}

function token(sub) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const datos = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, iat: 1_700_000_000, exp: 4_000_000_000 })}`
  return `${datos}.${createHmac('sha256', env.JWT_SECRET).update(datos).digest('base64url')}`
}

async function pedir(ruta, { method = 'GET', body, usuario = 'ana' } = {}) {
  const res = await worker.fetch(new Request(`https://w.test/api/ejercicio/${ruta}`, {
    method, headers: usuario ? { Authorization: `Bearer ${token(usuario)}` } : {},
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  }), env, {})
  return { status: res.status, cache: res.headers.get('Cache-Control'), allow: res.headers.get('Allow'), body: await res.json() }
}
const enviar = (ops, opciones) => pedir('cambios', { method: 'POST', body: { ops }, ...opciones })

const sesion = (datos = {}, op = {}) => ({
  tipo: 'sesion', clienteEn: '2026-03-02T10:00:00Z', ...op,
  datos: {
    origen: 'origen.inventado', inicio: '2026-03-02T08:00:00Z', fin: '2026-03-02T08:30:00Z', desfaseSeg: 3600,
    fecha: '2026-03-02', tipo: 74, titulo: null, etiqueta: null, duracionSeg: 1800, activoSeg: 1500,
    distanciaM: 912.5, kcalActivas: 180, kcalTotales: null, fcMedia: 120, fcMaxima: 150,
    segmentos: [{ inicio: '2026-03-02T08:00:00Z', fin: '2026-03-02T08:10:00.250Z', tipo: 62, repeticiones: null }],
    ...datos,
  },
})
const pasos = (datos = {}, op = {}) => ({
  tipo: 'pasos', clienteEn: '2026-03-02T22:00:00Z', ...op,
  datos: { fecha: '2026-03-02', pasos: 3000, distanciaM: null, objetivo: 7000, ...datos },
})
const reposo = (datos = {}, op = {}) => ({
  tipo: 'fcReposo', clienteEn: '2026-03-02T22:00:00Z', ...op, datos: { fecha: '2026-03-02', bpm: 58, ...datos },
})

const MARZO = 'desde=2026-03-01&hasta=2026-03-31'
const sesiones = async (q = MARZO, o) => (await pedir(`sesiones?${q}`, o)).body
const diario = async (q = MARZO, o) => (await pedir(`diario?${q}`, o)).body

test('sin sesión responde 401, sin consultar nada y sin caché', async () => {
  for (const [ruta, method] of [[`sesiones?${MARZO}`, 'GET'], [`diario?${MARZO}`, 'GET'], ['cambios', 'POST']]) {
    const r = await pedir(ruta, { method, usuario: null })
    assert.deepEqual([r.status, r.cache], [401, 'no-store'], ruta)
  }
  assert.equal(llamadas.length, 0)
})

test('404, 405 y usuario desconocido, también sin caché', async () => {
  const otra = await pedir('otra')
  const metodo = await pedir('cambios')
  const nadie = await pedir(`sesiones?${MARZO}`, { usuario: 'nadie' })
  assert.deepEqual([otra.status, metodo.status, metodo.allow, nadie.status], [404, 405, 'POST', 404])
  assert.ok([otra, metodo, nadie].every((r) => r.cache === 'no-store'))
})

test('lo que se sube se lee con la forma del contrato y null en lo ausente', async () => {
  const r = await enviar([sesion(), pasos({ pasos: null }), reposo()])
  assert.deepEqual([r.status, r.cache, r.body], [200, 'no-store', { aplicadas: 3, ignoradas: 0, rechazadas: [] }])
  assert.deepEqual(await sesiones(), { sesiones: [{
    ...sesion().datos,
    segmentos: [{ inicio: '2026-03-02T08:00:00Z', fin: '2026-03-02T08:10:00.250Z', tipo: 62, repeticiones: null }],
  }], hayMas: false })
  assert.deepEqual(await diario(), {
    pasos: [{ fecha: '2026-03-02', pasos: null, distanciaM: null, objetivo: 7000 }],
    fcReposo: [{ fecha: '2026-03-02', bpm: 58 }], hayMas: false,
  })
})

test('etiqueta vacía y segmentos null quedan como null y lista vacía', async () => {
  await enviar([sesion({ etiqueta: '  ', segmentos: null })])
  const [s] = (await sesiones()).sesiones
  assert.deepEqual([s.etiqueta, s.segmentos], [null, []])
})

test('repetir un lote no cambia nada', async () => {
  const lote = [sesion(), pasos(), reposo(), sesion({}, { eliminada: true, clienteEn: '2026-03-03T10:00:00Z' })]
  await enviar(lote.slice(0, 3))
  const antes = JSON.stringify(bd)
  assert.deepEqual((await enviar(lote.slice(0, 3))).body, { aplicadas: 0, ignoradas: 3, rechazadas: [] })
  assert.equal(JSON.stringify(bd), antes)
  await enviar([lote[3]])
  assert.equal((await enviar([lote[3]])).body.ignoradas, 1)
})

test('un clienteEn más antiguo se ignora y la etiqueta se puede quitar', async () => {
  await enviar([sesion({ etiqueta: 'Fuerza' })])
  const viejo = await enviar([sesion({ etiqueta: null }, { clienteEn: '2026-03-01T10:00:00Z' })])
  assert.equal(viejo.body.ignoradas, 1)
  assert.equal((await sesiones()).sesiones[0].etiqueta, 'Fuerza')
  await enviar([sesion({ etiqueta: null }, { clienteEn: '2026-03-03T10:00:00Z' })])
  assert.equal((await sesiones()).sesiones[0].etiqueta, null)
})

test('borrado lógico: no se devuelve, un envío antiguo no resucita y uno nuevo sí', async () => {
  await enviar([sesion(), pasos(), reposo()])
  const baja = { eliminada: true, clienteEn: '2026-03-05T10:00:00Z' }
  await enviar([sesion({}, baja), pasos({}, baja), reposo({}, baja)])
  assert.deepEqual((await sesiones()).sesiones, [])
  assert.deepEqual(await diario(), { pasos: [], fcReposo: [], hayMas: false })
  assert.equal(bd.ejercicio_sesiones.length, 1)

  await enviar([sesion()])
  assert.deepEqual((await sesiones()).sesiones, [])
  await enviar([sesion({}, { clienteEn: '2026-03-06T10:00:00Z' })])
  assert.equal((await sesiones()).sesiones.length, 1)
})

test('la ausencia no borra', async () => {
  await enviar([sesion(), pasos(), reposo()])
  await enviar([pasos({ fecha: '2026-03-03' }, { clienteEn: '2026-03-09T10:00:00Z' })])
  assert.equal((await sesiones()).sesiones.length, 1)
  const d = await diario()
  assert.deepEqual([d.pasos.length, d.fcReposo.length], [2, 1])
})

test('cada usuario solo ve y cambia lo suyo; usuario_id no se admite', async () => {
  await enviar([sesion(), pasos(), reposo()])
  assert.deepEqual(await sesiones(MARZO, { usuario: 'beto' }), { sesiones: [], hayMas: false })
  assert.deepEqual(await diario(MARZO, { usuario: 'beto' }), { pasos: [], fcReposo: [], hayMas: false })
  await enviar([sesion({}, { eliminada: true, clienteEn: '2026-03-09T10:00:00Z' })], { usuario: 'beto' })
  assert.equal((await sesiones()).sesiones.length, 1)

  const intruso = await pedir('cambios', { method: 'POST', usuario: 'beto',
    body: { usuario_id: 1, ops: [sesion({ usuario_id: 1 }), { ...pasos(), usuario_id: 1 }] } })
  assert.deepEqual(intruso.body.rechazadas.map((x) => x.codigo), ['campo_no_admitido', 'op_no_valida'])
  const rpc = llamadas.filter((l) => l.body)
  assert.deepEqual(rpc.map((l) => l.body.p_usuario_id), [1, 2])
})

test('rechaza operaciones mal formadas sin anular el resto del lote', async () => {
  const seg = (extra) => ({ inicio: '2026-03-02T08:00:00Z', fin: '2026-03-02T08:10:00Z', tipo: 62, repeticiones: null, ...extra })
  const sinEtiqueta = sesion()
  delete sinEtiqueta.datos.etiqueta
  const casos = [
    [null, 'op_no_valida'],
    [sesion({}, { eliminada: 'si' }), 'op_no_valida'],
    [{ ...pasos(), datos: [] }, 'op_no_valida'],
    [{ ...pasos(), tipo: 'sueño' }, 'tipo_no_valido'],
    [{ ...pasos(), tipo: 'constructor' }, 'tipo_no_valido'],
    [pasos({}, { clienteEn: '2026-03-02' }), 'cliente_en_no_valido'],
    [pasos({}, { clienteEn: '2099-01-01T00:00:00Z' }), 'cliente_en_futuro'],
    [pasos({ extra: 1 }), 'campo_no_admitido'],
    [sinEtiqueta, 'falta_campo'],
    [pasos({ pasos: -1 }), 'campo_no_valido'],
    [pasos({ pasos: 1.5 }), 'campo_no_valido'],
    [pasos({ distanciaM: '10' }), 'campo_no_valido'],
    [pasos({ fecha: '2026-02-30' }), 'campo_no_valido'],
    [pasos({ fecha: null }), 'campo_no_valido'],
    [reposo({ bpm: 0 }), 'campo_no_valido'],
    [reposo({ bpm: null }), 'campo_no_valido'],
    [sesion({ origen: '' }), 'campo_no_valido'],
    [sesion({ inicio: '2026-03-02 08:00' }), 'campo_no_valido'],
    [sesion({ fin: '2026-03-02T07:00:00Z' }), 'campo_no_valido'],
    [sesion({ etiqueta: 'x'.repeat(41) }), 'campo_no_valido'],
    [sesion({ kcalActivas: -0.1 }), 'campo_no_valido'],
    [sesion({ duracionSeg: null }), 'campo_no_valido'],
    [sesion({ segmentos: 'x' }), 'campo_no_valido'],
    [sesion({ segmentos: [seg({ otra: 1 })] }), 'campo_no_valido'],
    [sesion({ segmentos: [seg({ fin: '2026-03-02T07:00:00Z' })] }), 'campo_no_valido'],
    [sesion({ segmentos: [seg({ repeticiones: -1 })] }), 'campo_no_valido'],
    [sesion({ segmentos: Array(MAX_SEGMENTOS + 1).fill(seg()) }), 'campo_no_valido'],
  ]
  const r = await enviar([...casos.map(([op]) => op), reposo()])
  assert.equal(r.status, 200)
  assert.equal(r.body.aplicadas, 1)
  assert.deepEqual(r.body.rechazadas, casos.map(([, codigo], indice) => ({ indice, codigo })))
})

test('admite los límites: 1.000 segmentos y etiqueta de 40 caracteres', () => {
  const uno = sesion().datos.segmentos[0]
  assert.ok(validarOp(sesion({ segmentos: Array(MAX_SEGMENTOS).fill(uno), etiqueta: 'ñ'.repeat(40) })).op)
})

test('el mismo instante escrito de otra forma es la misma sesión', async () => {
  await enviar([sesion()])
  await enviar([sesion({ inicio: '2026-03-02T09:00:00.000000+01:00' }, { clienteEn: '2026-03-04T10:00:00Z' })])
  assert.equal(bd.ejercicio_sesiones.length, 1)
})

test('cuerpo no válido y lote demasiado grande', async () => {
  for (const body of ['{', '{}', '{"ops":[]}', 'null']) {
    assert.equal((await pedir('cambios', { method: 'POST', body })).status, 400, body)
  }
  const muchas = await enviar(Array(MAX_OPS + 1).fill(reposo()))
  const enorme = await pedir('cambios', { method: 'POST', body: 'x'.repeat(MAX_BYTES + 1) })
  assert.deepEqual([muchas.status, enorme.status, muchas.cache, llamadas.length], [413, 413, 'no-store', 0])
  assert.equal((await enviar(Array(MAX_OPS).fill(reposo()))).status, 200)
})

test('parámetros de lectura: obligatorios, ordenados y de 5 años como máximo', async () => {
  const malos = ['', 'desde=2026-01-01', 'desde=2026-02-01&hasta=2026-01-01', 'desde=2026-01-01&hasta=2031-01-02',
    'desde=2026-02-30&hasta=2026-03-31', `${MARZO}&pagina=0`, `${MARZO}&pagina=1.5`, `${MARZO}&pagina=x`,
    'desde=2026-01-01)&hasta=2026-03-31']
  for (const q of malos) {
    for (const ruta of ['sesiones', 'diario']) {
      const r = await pedir(`${ruta}?${q}`)
      assert.deepEqual([r.status, r.cache], [400, 'no-store'], `${ruta}?${q}`)
    }
  }
  assert.equal(llamadas.length, 0)
  assert.equal((await pedir('sesiones?desde=2026-01-01&hasta=2031-01-01')).status, 200)
})

test('paginación y orden', async () => {
  const dia = (i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10)
  // Se envían del último al primero para comprobar el orden
  const ops = Array.from({ length: 501 }, (_, i) => 500 - i).flatMap((i) => [
    sesion({ inicio: `${dia(i)}T08:00:00Z`, fin: `${dia(i)}T09:00:00Z`, fecha: dia(i), segmentos: [] }),
    pasos({ fecha: dia(i) }),
  ])
  for (let i = 0; i < ops.length; i += MAX_OPS) await enviar(ops.slice(i, i + MAX_OPS))
  await enviar([reposo({ fecha: dia(0) })])

  const rango = 'desde=2025-01-01&hasta=2026-12-31'
  const [s1, s2] = [await sesiones(rango), await sesiones(`${rango}&pagina=2`)]
  assert.deepEqual([s1.sesiones.length, s1.hayMas, s2.sesiones.length, s2.hayMas], [500, true, 1, false])
  assert.deepEqual([s1.sesiones[0].fecha, s2.sesiones[0].fecha], [dia(0), dia(500)])
  const [d1, d2] = [await diario(rango), await diario(`${rango}&pagina=2`)]
  assert.deepEqual([d1.pasos.length, d1.fcReposo.length, d1.hayMas], [500, 1, true])
  assert.deepEqual([d2.pasos.length, d2.fcReposo.length, d2.hayMas], [1, 0, false])
})

test('un fallo de la base da un error genérico y en el log solo va el código', async () => {
  fallo = 'detalle interno 2026-03-02 58'
  const respuestas = [await enviar([reposo()]), await pedir(`sesiones?${MARZO}`), await pedir(`diario?${MARZO}`)]
  for (const r of respuestas) {
    assert.deepEqual([r.status, r.cache], [503, 'no-store'])
    assert.doesNotMatch(JSON.stringify(r.body), /interno/)
  }
  assert.equal(registrado.length, 3)
  for (const linea of registrado) assert.match(linea, /^\[ejercicio\] [^:]+: 500$/)
})

test('un error inesperado da 500 sin escribir el mensaje en el log', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (String(url).includes('password_changed_at')) return Response.json([])
    throw new Error('dato sensible')
  })
  const r = await pedir(`sesiones?${MARZO}`)
  assert.deepEqual([r.status, r.cache, r.body.error], [500, 'no-store', 'Error interno'])
  assert.deepEqual(registrado, ['[ejercicio] Error interno: Error'])
})

test('el SQL inserta las mismas columnas que envía el Worker y no crea políticas', () => {
  const sql = readFileSync(new URL('../../server/migrations/014_ejercicio.sql', import.meta.url), 'utf8')
  for (const op of [sesion(), pasos(), reposo()]) {
    const [tabla] = TABLAS[op.tipo]
    const insert = new RegExp(`INSERT INTO ${tabla} AS t \\(([^)]*)\\)`).exec(sql)[1].split(',').map((c) => c.trim())
    const delServidor = ['usuario_id', 'cliente_en', 'actualizado_en', 'eliminado_en']
    assert.deepEqual(insert.filter((c) => !delServidor.includes(c)).sort(),
      Object.keys(validarOp(op).op.datos).sort(), tabla)
    assert.match(sql, new RegExp(`ALTER TABLE ${tabla}\\s+ENABLE ROW LEVEL SECURITY`))
  }
  assert.doesNotMatch(sql, /CREATE POLICY/i)
  assert.match(sql, /REVOKE ALL ON FUNCTION ejercicio_aplicar_cambios\(BIGINT, JSONB\) FROM PUBLIC, anon, authenticated/)
})

// ── Bitácora de natación ─────────────────────────────────────────────────────

const anotacion = (numero, fecha, extra = {}) => ({ usuario_id: 1, numero, fecha, ...extra })
const rango = 'natacion?desde=2030-01-01&hasta=2030-12-31'

test('bitácora: sin sesión 401 y solo admite GET y POST, sin caché', async () => {
  const anonimo = await pedir(rango, { usuario: null })
  assert.equal(anonimo.status, 401)
  assert.equal(anonimo.cache, 'no-store')
  const post = await pedir('natacion', { method: 'PUT', body: {} })
  assert.equal(post.status, 405)
  assert.equal(post.allow, 'GET, POST')
  assert.equal(post.cache, 'no-store')
  assert.equal(llamadas.length, 0)
})

test('bitácora: todos los campos, null en lo ausente y solo lo del usuario', async () => {
  bd.ejercicio_natacion_bitacora.push(
    anotacion(1, '2030-03-01', { distancia_m: 500, largos: 20, observaciones: 'texto inventado' }),
    { ...anotacion(1, '2030-03-01'), usuario_id: 2, distancia_m: 999 })
  const { status, cache, body } = await pedir(rango)
  assert.equal(status, 200)
  assert.equal(cache, 'no-store')
  assert.equal(body.hayMas, false)
  assert.equal(body.sesiones.length, 1)
  const esperado = Object.fromEntries(BITACORA.map(([nombre]) => [nombre, null]))
  assert.deepEqual(body.sesiones[0], { ...esperado, numero: 1, fecha: '2030-03-01',
    distanciaM: 500, largos: 20, observaciones: 'texto inventado' })
})

test('bitácora: filtra por fecha (extremos incluidos), ordena y pagina', async () => {
  bd.ejercicio_natacion_bitacora.push(
    anotacion(3, '2030-12-31'), anotacion(2, '2030-01-01'), anotacion(1, '2030-01-01'),
    anotacion(4, '2029-12-31'), anotacion(5, '2031-01-01'))
  const { body } = await pedir(rango)
  assert.deepEqual(body.sesiones.map((s) => s.numero), [1, 2, 3])

  bd.ejercicio_natacion_bitacora = Array.from({ length: 501 }, (_, i) => anotacion(i + 1, '2030-05-05'))
  const primera = await pedir(rango)
  assert.equal(primera.body.sesiones.length, 500)
  assert.equal(primera.body.hayMas, true)
  const segunda = await pedir(`${rango}&pagina=2`)
  assert.equal(segunda.body.sesiones.length, 1)
  assert.equal(segunda.body.hayMas, false)
})

test('bitácora: formato de fechas y 5 años como máximo', async () => {
  for (const consulta of ['', '?desde=2030-01-01', '?desde=01/01/2030&hasta=2030-02-01',
    '?desde=2030-02-30&hasta=2030-03-01', '?desde=2030-02-01&hasta=2030-01-01',
    '?desde=2030-01-01&hasta=2035-01-02', `?desde=2030-01-01&hasta=2030-02-01&pagina=0`]) {
    const res = await pedir(`natacion${consulta}`)
    assert.equal(res.status, 400, consulta)
    assert.equal(res.cache, 'no-store')
  }
  assert.equal(llamadas.length, 0)
  assert.equal((await pedir('natacion?desde=2030-01-01&hasta=2035-01-01')).status, 200)
})

test('bitácora: un fallo de la base da 503 y en el log solo va el código', async () => {
  fallo = 'detalle con datos inventados'
  const res = await pedir(rango)
  assert.equal(res.status, 503)
  assert.ok(!JSON.stringify([res.body, registrado]).includes('detalle con datos'))
  assert.ok(registrado.some((l) => l.includes('500')))
})

test('bitácora: la migración 015 tiene las columnas que pide el Worker', () => {
  const sql = readFileSync(new URL('../../server/migrations/015_ejercicio_natacion_bitacora.sql', import.meta.url), 'utf8')
  const cuerpo = sql.slice(sql.indexOf('CREATE TABLE'), sql.indexOf('PRIMARY KEY (usuario_id, numero)'))
  const columnas = [...cuerpo.matchAll(/^  ([a-z0-9_]+) +(?:BIGINT|INTEGER|DATE|TEXT|NUMERIC|TIMESTAMPTZ)/gm)].map((m) => m[1])
  assert.deepEqual(columnas, ['usuario_id', ...BITACORA.map(([, c]) => c), 'actualizado_en'])
  assert.ok(!/CREATE\s+POLICY/i.test(sql))
})

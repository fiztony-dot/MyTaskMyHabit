// Pruebas de los endpoints de Hábitos con Supabase simulado.
// Ejecutar desde task-worker/:  node --test test/
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import worker from '../src/index.js'
import { handleHabitos, validarOp, MAX_OPS, MAX_BYTES } from '../src/habitos.js'

let llamadas, respuesta
beforeEach(() => { llamadas = []; respuesta = () => ({ data: [], error: null }) })

const helpers = {
  json: (data, status = 200) => new Response(JSON.stringify(data), { status }),
  requireAuth: async (r) => r.headers.get('Authorization') ? { user: { sub: 'u' } } : { error: new Response('{}', { status: 401 }) },
  resolveUser: async () => 1,
  supabaseRequest: async (_env, method, path, body) => { llamadas.push({ method, path, body }); return respuesta(path, body) },
}

async function pedir(ruta, { method = 'GET', body, auth = true } = {}) {
  const request = new Request(`https://w.test${ruta}`, {
    method, headers: auth ? { Authorization: 'Bearer x' } : {},
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
  const res = await handleHabitos(request, {}, helpers)
  return { status: res.status, allow: res.headers.get('Allow'), body: await res.json() }
}

const registro = (extra = {}) => ({
  tabla: 'habitos_registros', accion: 'upsert', cliente_en: '2027-01-10T20:15:00Z',
  datos: { habito_id: 7, fecha: '2027-01-10', valor_progreso: 1, completado: true, valor_decimal: 0, id_local: 3 },
  ...extra,
})
const aplicaTodo = (_p, body) => ({ data: { aplicadas: body.p_ops.length, rechazadas: [] }, error: null })

test('sin token responde 401 y no consulta nada', async () => {
  assert.equal((await pedir('/api/habitos/definiciones', { auth: false })).status, 401)
  assert.equal(llamadas.length, 0)
})

test('el router del Worker lleva /api/habitos a estos handlers', async () => {
  const res = await worker.fetch(new Request('https://w.test/api/habitos/cambios'), {}, {})
  assert.equal(res.status, 405)
  assert.equal(res.headers.get('Allow'), 'POST')
})

test('método no permitido: 405 en español', async () => {
  const r = await pedir('/api/habitos/registros', { method: 'DELETE' })
  assert.deepEqual([r.status, r.allow, r.body.error], [405, 'GET', 'Método no permitido'])
  assert.equal((await pedir('/api/habitos/otra')).status, 404)
})

test('el usuario sale del JWT y no se admite en el cuerpo', async () => {
  respuesta = aplicaTodo
  const intruso = registro()
  intruso.datos.usuario_id = 99
  const r = await pedir('/api/habitos/cambios', { method: 'POST', body: { usuario_id: 99, ops: [intruso, registro()] } })
  assert.equal(llamadas[0].body.p_usuario_id, 1)
  assert.equal(r.body.data.aplicadas, 1)
  assert.match(r.body.data.rechazadas[0].motivo, /usuario_id/)
})

test('rechaza campos no válidos sin anular el resto del lote', async () => {
  respuesta = aplicaTodo
  const malas = [
    registro({ tabla: 'usuarios' }), registro({ tabla: 'constructor' }), registro({ accion: 'x' }),
    registro({ cliente_en: '2027-01-10' }),
    registro({ datos: { ...registro().datos, fecha: '2027-02-30' } }),
    registro({ datos: { ...registro().datos, valor_progreso: 1.5 } }),
    registro({ datos: { ...registro().datos, completado: 'true' } }),
    registro({ datos: { habito_id: 7 } }), null,
  ]
  const r = await pedir('/api/habitos/cambios', { method: 'POST', body: { ops: [...malas, registro()] } })
  assert.equal(r.status, 200)
  assert.equal(r.body.data.aplicadas, 1)
  assert.deepEqual(r.body.data.rechazadas.map((x) => x.indice), malas.map((_, i) => i))
})

test('el borrado solo necesita la clave y los tramos admiten texto JSON', () => {
  const baja = validarOp(registro({ accion: 'delete', datos: { habito_id: 7, fecha: '2027-01-10' } }))
  assert.deepEqual(baja.op.datos, { habito_id: 7, fecha: '2027-01-10' })
  const version = validarOp({
    tabla: 'habitos_versiones', accion: 'upsert', cliente_en: '2027-01-10T20:15:00+01:00',
    datos: {
      habito_id: 1, fecha_inicio: '2027-01-01', frecuencia: 'DIARIA', tipo_objetivo: 'LIMITE_MAXIMO', veces_por_dia: 1,
      es_compuesto_por_tareas: false, puede_superar_100: false, tipo_medicion: 'BINARIO', id_local: 1,
      tramos_limite: '[{"desde":0,"hasta":null,"porcentaje":100}]',
    },
  })
  assert.equal(version.op.datos.tramos_limite[0].porcentaje, 100)
  assert.equal(version.op.datos.objetivo_valor, null)
})

test('aplica los padres antes que los hijos conservando el índice original', async () => {
  respuesta = aplicaTodo
  const categoria = { tabla: 'habitos_categorias', accion: 'upsert', cliente_en: '2027-01-10T20:15:00Z',
    datos: { id: 1, nombre: 'C', icono: 'c', color: '#000000', orden: 0 } }
  await pedir('/api/habitos/cambios', { method: 'POST', body: { ops: [registro(), categoria] } })
  assert.deepEqual(llamadas[0].body.p_ops.map((o) => [o.tabla, o.i]), [['habitos_categorias', 1], ['habitos_registros', 0]])
  assert.equal(llamadas.length, 1)
})

test('límite de lote', async () => {
  const demasiadas = await pedir('/api/habitos/cambios', { method: 'POST', body: { ops: Array(MAX_OPS + 1).fill(registro()) } })
  const enorme = await pedir('/api/habitos/cambios', { method: 'POST', body: 'x'.repeat(MAX_BYTES + 1) })
  assert.deepEqual([demasiadas.status, enorme.status, llamadas.length], [413, 413, 0])
  respuesta = aplicaTodo
  const justo = await pedir('/api/habitos/cambios', { method: 'POST', body: { ops: Array(MAX_OPS).fill(registro()) } })
  assert.equal(justo.body.data.aplicadas, MAX_OPS)
})

test('traduce los rechazos de la base de datos y oculta sus errores', async () => {
  respuesta = () => ({ data: { aplicadas: 0, rechazadas: [{ i: 0, codigo: '23503' }] }, error: null })
  const r = await pedir('/api/habitos/cambios', { method: 'POST', body: { ops: [registro()] } })
  assert.match(r.body.data.rechazadas[0].motivo, /no existe/)
  respuesta = () => ({ data: null, error: { status: 500, message: 'detalle interno' } })
  const fallo = await pedir('/api/habitos/cambios', { method: 'POST', body: { ops: [registro()] } })
  assert.equal(fallo.status, 503)
  assert.doesNotMatch(JSON.stringify(fallo.body), /interno/)
})

test('las definiciones se leen completas aunque Supabase corte la respuesta', async () => {
  respuesta = (path) => {
    const desde = Number(/offset=(\d+)/.exec(path)[1])
    const total = path.startsWith('habitos_versiones?') ? 2500 : 0
    return { data: Array(Math.max(0, Math.min(1000, total - desde))).fill({}), error: null }
  }
  const r = await pedir('/api/habitos/definiciones')
  assert.equal(r.body.data.versiones.length, 2500)
  assert.ok(llamadas.every((l) => l.path.includes('usuario_id=eq.1') && l.path.includes('eliminado_en=is.null')))
})

test('registros: rango obligatorio y paginado', async () => {
  for (const q of ['', '?desde=2027-01-01', '?desde=2027-02-01&hasta=2027-01-01', '?desde=2027-01-01&hasta=2027-01-31&pagina=0',
    '?desde=2027-01-01&hasta=2027-01-31&tipo=x', '?desde=2027-01-01)&hasta=2027-01-31']) {
    assert.equal((await pedir(`/api/habitos/registros${q}`)).status, 400, q)
  }
  respuesta = () => ({ data: Array(501).fill({}), error: null })
  const r = await pedir('/api/habitos/registros?desde=2027-01-01&hasta=2027-01-31&pagina=2')
  assert.deepEqual([r.body.data.length, r.body.hayMas, r.body.pagina], [500, true, 2])
  assert.match(llamadas.at(-1).path, /fecha=gte\.2027-01-01&fecha=lte\.2027-01-31&order=fecha,habito_id&limit=501&offset=500/)
})

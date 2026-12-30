// Frases inventadas. Los resultados esperados son los de VozTaskParser.kt con la misma hora, salvo
// las diferencias que se indican.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { interpretar, horaLocal } from '../src/voz-tarea.js'
import worker from '../src/index.js'

const AHORA = new Date('2026-12-30T16:45:10Z') // miércoles, hora «de pared»
const casos = [
  // frase, título, fecha, hora, prioridad
  ['comprar pan', 'Comprar pan', null, null, 'MEDIA'],
  ['Comprar pan mañana a las 5 de la tarde', 'Comprar pan', '2026-12-31', '17:00', 'MEDIA'],
  ['llamar al taller pasado mañana a las 10:30', 'Llamar al taller', '2027-01-01', '10:30', 'MEDIA'],
  ['regar las plantas hoy', 'Regar las plantas', '2026-12-30', null, 'MEDIA'],
  ['sacar la basura esta noche', 'Sacar la basura', '2026-12-30', '21:00', 'MEDIA'],
  ['revisar el coche en 2 horas', 'Revisar el coche', '2026-12-30', '18:45', 'MEDIA'],
  ['apagar el horno en 30 minutos', 'Apagar el horno', '2026-12-30', '17:15', 'MEDIA'],
  ['pagar el seguro el 15', 'Pagar el seguro', '2027-01-15', null, 'MEDIA'],
  ['dentista el 31', 'Dentista', '2026-12-31', null, 'MEDIA'],
  ['renovar el carnet el quince de mayo', 'Renovar el carnet', '2027-05-15', null, 'MEDIA'],
  ['enviar la factura 15/02', 'Enviar la factura', '2027-02-15', null, 'MEDIA'],
  ['reunión el viernes a las cinco y media', 'Reunión el', '2027-01-01', '05:30', 'MEDIA'],
  ['yoga el miércoles a las 9', 'Yoga el', '2027-01-06', '09:00', 'MEDIA'],
  ['cenar a las nueve por la noche', 'Cenar', '2026-12-30', '21:00', 'MEDIA'],
  ['ordenar el trastero a las 8', 'Ordenar el trastero', null, '08:00', 'MEDIA'],
  ['mandar el informe urgente', 'Mandar el informe', null, null, 'ALTA'],
  ['llamar ya al fontanero', 'Llamar al fontanero', null, null, 'ALTA'],
  ['Ya, pedir cita', ', pedir cita', null, null, 'ALTA'],
  ['pintar la valla sin prisa', 'Pintar la valla sin prisa', null, null, 'BAJA'],
  ['ir a la playa el sábado', 'Ir a la playa el', '2027-01-02', null, 'MEDIA'], // «playa» no es «ya» ni una hora
  ['ver el proyecto de yayo cuando puedas', 'Ver el proyecto de yayo cuando puedas', null, null, 'BAJA'],
  ['mañana', 'Mañana', '2026-12-31', null, 'MEDIA'],
]

test('fecha, hora, prioridad y título como en Android', () => {
  for (const [frase, titulo, fecha_limite, hora_limite, prioridad] of casos) {
    assert.deepEqual(interpretar(frase, AHORA), { titulo, fecha_limite, hora_limite, prioridad }, frase)
  }
})

const comprobar = (lista) => {
  for (const [frase, titulo, fecha_limite, hora_limite, prioridad = 'MEDIA'] of lista) {
    assert.deepEqual(interpretar(frase, AHORA), { titulo, fecha_limite, hora_limite, prioridad }, frase)
  }
}

test('el título conserva las tildes y las eñes dictadas', () => comprobar([
  ['Revisar la dirección del albañil mañana', 'Revisar la dirección del albañil', '2026-12-31', null],
  ['pedir el PIÑÓN de la bici el miércoles urgente', 'Pedir el piñón de la bici el', '2026-12-30', null, 'ALTA'],
  ['felicitar el año a Begoña a las 8', 'Felicitar el año a begoña', null, '08:00'],
  ['Ñoquis para la cena', 'Ñoquis para la cena', null, null],
  ['cambiar la bombilla del salón'.normalize('NFD'), 'Cambiar la bombilla del salón', null, null],
]))

test('«a la…» solo sale del título si es una hora', () => comprobar([
  ['ir a la piscina', 'Ir a la piscina', null, null],
  ['llevar la merienda a las niñas', 'Llevar la merienda a las niñas', null, null],
  ['llamar a la una', 'Llamar', null, '01:00'],
  ['llamar a las 8', 'Llamar', null, '08:00'],
  ['salir a las ocho y media', 'Salir', null, '08:30'],
  ['ir a la oficina a las 17:30', 'Ir a la oficina', null, '17:30'],
  ['comprar entradas a las 30', 'Comprar entradas a las 30', null, null],
  ['fichar a las 9:75', 'Fichar a las 9:75', null, null],
]))

test('«mañana por la mañana» es mañana', () => comprobar([
  ['llamar al gestor mañana por la mañana', 'Llamar al gestor', '2026-12-31', '09:00'],
  ['mañana por la mañana a las 11 regar', 'Regar', '2026-12-31', '11:00'],
  // Lo demás, como estaba
  ['regar por la mañana', 'Regar por la', '2026-12-30', '09:00'],
  ['regar esta mañana', 'Regar esta', '2026-12-30', '09:00'],
  ['regar esta tarde', 'Regar', '2026-12-30', '17:00'],
]))

test('«mañana por la tarde» y «mañana por la noche» son mañana', () => comprobar([
  ['regar mañana por la tarde', 'Regar', '2026-12-31', '17:00'],
  ['sacar al perro mañana por la noche', 'Sacar al perro', '2026-12-31', '21:00'],
  ['mañana por la tarde a las 6 llamar', 'Llamar', '2026-12-31', '18:00'],
  ['mañana por la noche a las once cerrar', 'Cerrar', '2026-12-31', '23:00'],
]))

test('las horas en letra se reconocen como las de número', () => {
  comprobar([
    ['ir a la piscina a las cinco', 'Ir a la piscina', null, '05:00'],
    ['llevar a las niñas a la playa a las ocho y media', 'Llevar a las niñas a la playa', null, '08:30'],
    ['ir a la piscina esta tarde a las cinco', 'Ir a la piscina', '2026-12-30', '17:00'],
    ['pasar a la tienda a la una y cuarto', 'Pasar a la tienda', null, '01:15'],
  ])
  for (const [n, letra] of [[1, 'una'], [5, 'cinco'], [12, 'doce'], [21, 'veintiuna']]) {
    for (const resto of ['', ' de la mañana', ' de la tarde', ' de la noche', ' el miércoles']) {
      const frase = (h) => interpretar(`ir a la playa a ${n === 1 ? 'la' : 'las'} ${h}${resto}`, AHORA)
      assert.deepEqual(frase(letra), frase(n), `${letra}${resto}`)
    }
  }
})

test('la hora es la de España, en invierno y en verano', () => {
  assert.equal(horaLocal(new Date('2026-12-31T23:30:00Z')).toISOString(), '2027-01-01T00:30:00.000Z')
  assert.equal(horaLocal(new Date('2027-07-01T22:30:00Z')).toISOString(), '2027-07-02T00:30:00.000Z')
})

const env = { JWT_SECRET: 'secreto-de-prueba', SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'x' }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const cuerpo = `${b64({ alg: 'HS256' })}.${b64({ sub: 'ana', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600 })}`
const TOKEN = `${cuerpo}.${createHmac('sha256', env.JWT_SECRET).update(cuerpo).digest('base64url')}`
const pedir = (body, token = TOKEN) => worker.fetch(new Request('https://api.test/api/tareas/voz', {
  method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body }), env, {})

test('la ruta exige sesión, valida el tamaño, no guarda nada y no escribe el texto en los logs', async (t) => {
  const logs = []
  for (const m of ['log', 'warn', 'error', 'info']) t.mock.method(console, m, (...a) => logs.push(a.join(' ')))
  const escrituras = []
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    if ((init.method ?? 'GET') !== 'GET') escrituras.push(String(url))
    return Response.json([{ id: 1, password_changed_at: null }])
  })
  assert.equal((await pedir(JSON.stringify({ texto: 'secreto inventado' }), '')).status, 401)
  assert.equal((await pedir('no es json')).status, 400)
  assert.equal((await pedir(JSON.stringify({ texto: '  ' }))).status, 400)
  assert.equal((await pedir(JSON.stringify({ texto: 'a'.repeat(301) }))).status, 413)
  const res = await pedir(JSON.stringify({ texto: 'secreto inventado urgente' }))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('Cache-Control'), 'no-store')
  assert.equal((await res.json()).data.prioridad, 'ALTA')
  assert.deepEqual(escrituras, [])
  assert.ok(!logs.join(' ').includes('inventado'))
})

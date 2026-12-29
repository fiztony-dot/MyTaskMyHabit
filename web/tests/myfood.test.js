import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { FICHEROS, ORIGEN, contenido } from '../scripts/sync-myfood.mjs'
import * as C from '../src/lib/myfood/calc.js'
import { PESTANAS, cuerpo, nuevaVista } from '../src/lib/myfood/vistas.js'
import { seGuarda } from '../src/lib/cacheApi.js'

const aqui = (r) => fileURLToPath(new URL(`../${r}`, import.meta.url))
const { escenarios } = JSON.parse(readFileSync(aqui('tests/myfood-paridad.json'), 'utf8'))

test('las cuentas y las pantallas son las del proyecto MyFood, sin cambios', { skip: !existsSync(ORIGEN) && 'no está el proyecto MyFood' }, () => {
  for (const [origen, destino] of FICHEROS) {
    assert.equal(readFileSync(aqui(destino), 'utf8').replaceAll('\r\n', '\n'), contenido(origen, destino), `${destino}: node scripts/sync-myfood.mjs`)
  }
})

test('las mismas cifras que la app con los mismos datos', () => {
  for (const e of escenarios) {
    const datos = C.preparar(e.envio)
    for (const c of e.casos) {
      const r = C.resumen(datos, c.desde, c.hasta, e.hoy)
      const donde = `${e.nombre} ${c.periodo} ${c.ancla}`
      assert.equal(r.dias, c.dias, donde)
      assert.equal(C.recuento(r), c.recuento, donde)
      C.CAMPOS.forEach((k, i) => {
        const m = r.media(k)
        assert.ok(c.medias[i] === null ? m === null : Math.abs(m - c.medias[i]) < 1e-6, `${donde} media ${k}`)
      })
      assert.deepEqual([r.cumplidos().dentro, r.cumplidos().de], c.cumplidos, donde)
    }
  }
})

test('todas las pantallas se pintan', () => {
  for (const e of escenarios) {
    const datos = C.preparar(e.envio)
    for (const [pestana] of PESTANAS) {
      for (const periodo of ['semana', 'mes', 'trimestre', 'anio']) {
        const vista = { ...nuevaVista(e.hoy), periodo }
        assert.doesNotMatch(cuerpo(datos, vista, e.hoy, pestana), /undefined|NaN/, `${e.nombre} ${pestana} ${periodo}`)
      }
    }
  }
})

test('los nombres de alimentos no se interpretan como HTML', () => {
  const envio = structuredClone(escenarios[0].envio)
  envio.alimentos.forEach((a) => { a[0] = `<img src=x onerror=alert(1)>${a[0]}` })
  const datos = C.preparar(envio)
  for (const [pestana] of PESTANAS) assert.doesNotMatch(cuerpo(datos, nuevaVista(escenarios[0].hoy), escenarios[0].hoy, pestana), /<img/, pestana)
})

test('el service worker no guarda nada de MyFood', () => {
  assert.equal(seGuarda(new URL('https://api.myafiappdomain.com/api/myfood/datos')), false)
  assert.equal(seGuarda(new URL('https://api.myafiappdomain.com/api/tareas')), true)
})

const conPropuesta = () => {
  const envio = structuredClone(escenarios[0].envio)
  // el escenario no trae fichas: una del primer alimento anotado
  const de = envio.apuntes[0][2]
  const i = { ref: '1-100', nombre: envio.alimentos[de][0], marca: null, porMl: false, racion: null, n: C.CAMPOS.map(() => 1), grupo: null, nova: null, apuntes: 1, en: [de], ok: false }
  envio.fichas = [i]
  i.c = { origen: {}, propuesta: { fibra: { v: 3, de: 'Ciqual, como «pan»' }, sal: { v: 1, de: 'Ciqual, como «pan»' } }, foto: false, seguro: true, omega: [null, null, null] }
  const j = C.CAMPOS.indexOf('fibra')
  i.n[j] = null
  for (const a of envio.apuntes) if (i.en.includes(a[2])) a[4 + j] = null
  return { envio, ficha: i, j }
}

test('Completar datos: se enseña lo propuesto y aceptarlo solo rellena lo que faltaba', () => {
  const { envio, ficha, j } = conPropuesta()
  const datos = C.preparar(envio)
  datos.editable = true
  const vista = { ...nuevaVista(escenarios[0].hoy), completar: true }
  const html = cuerpo(datos, vista, escenarios[0].hoy, 'analisis')
  assert.match(html, /Completar datos/)
  assert.match(html, /data-responder="aceptar"/)
  assert.match(html, /Aceptar el seguro/)
  const c = (v) => ({ id: 1, ficha: ficha.ref, superpuesta: true, apuntes: false, cambios: { completar: v } })
  const si = C.conCorrecciones(envio, [c('aceptar')])
  const suyos = si.apuntes.filter((a) => ficha.en.includes(a[2]))
  assert.ok(suyos.length && suyos.every((a) => a[4 + j] === (3 * a[3]) / 100))
  assert.deepEqual(si.apuntes.map((a) => [a[4], a[5]]), envio.apuntes.map((a) => [a[4], a[5]]))
  assert.equal(C.problemaCambios({ completar: 'aceptar' }), null)
  assert.notEqual(C.problemaCambios({ completar: 'otra' }), null)
  const no = C.conCorrecciones(envio, [c('nose')])
  assert.deepEqual(no.apuntes, envio.apuntes)
  assert.deepEqual(no.fichas[0].c.propuesta, {})
})

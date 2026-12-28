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

import test from 'node:test'
import assert from 'node:assert/strict'
import { anotado, fechasDe, inicial, peticionDe, problemaFechas, textoBoton, textoFechas } from '../src/lib/myfood/periodoInforme.js'
import * as C from '../src/lib/myfood/calc.js'

const HOY = '2026-12-28'
const libre = (desde, hasta) => ({ periodo: 'libre', desde, hasta })

test('por defecto, el mes actual', () => {
  const e = inicial(HOY)
  assert.deepEqual(fechasDe(e), ['2026-12-01', '2026-12-31'])
  assert.equal(textoBoton(e, HOY), 'Analizar diciembre')
  assert.deepEqual(peticionDe(e), { periodo: 'mes', ancla: HOY })
  assert.equal(textoFechas(...fechasDe(e), HOY), 'Del 1 al 31 de diciembre')
})

test('el botón nombra el periodo', () => {
  assert.equal(textoBoton(libre('2026-12-10', '2026-12-20'), HOY), 'Analizar del 10 al 20 de diciembre')
  assert.equal(textoBoton(libre('2026-12-28', '2026-12-28'), HOY), 'Analizar el 28 de diciembre')
  assert.equal(textoBoton(libre('2025-12-29', '2026-01-04'), HOY), 'Analizar del 29 de diciembre de 2025 al 4 de enero de 2026')
  assert.equal(textoBoton({ periodo: 'trimestre', ancla: HOY }, HOY), 'Analizar de octubre a diciembre')
  assert.equal(textoBoton({ periodo: 'mes', ancla: '2025-03-05' }, HOY), 'Analizar marzo de 2025')
  assert.equal(textoBoton({ periodo: 'anio', ancla: HOY }, HOY), 'Analizar 2026')
  assert.equal(textoBoton({ periodo: 'semana', ancla: HOY }, HOY), 'Analizar del 28 de diciembre de 2026 al 3 de enero de 2027')
})

test('fechas personalizadas que no valen', () => {
  assert.match(problemaFechas(libre('', HOY), HOY), /dos fechas/)
  assert.match(problemaFechas(libre('2026-12-20', '2026-12-10'), HOY), /posterior/)
  assert.match(problemaFechas(libre(HOY, '2026-12-29'), HOY), /futuras/)
  assert.match(problemaFechas(libre('2025-12-28', HOY), HOY), /un año/)
  assert.equal(problemaFechas(libre('2025-12-29', HOY), HOY), null)
})

test('los días anotados, con hoy aparte', () => {
  const datos = C.preparar({ alimentos: [['A', 'a', false, 2]], apuntes: ['2026-12-01', '2026-12-01', '2026-12-05', HOY].map((f) => [f, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1]) })
  assert.equal(anotado(datos, '2026-12-01', '2026-12-31', HOY).texto, '2 días anotados y hoy en curso')
  assert.equal(anotado(datos, HOY, HOY, HOY).texto, 'Solo hoy, en curso')
  assert.deepEqual(anotado(datos, '2026-11-01', '2026-11-30', HOY), { dias: 0, hoy: false, hay: false, texto: 'Nada anotado' })
})

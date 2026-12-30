// Todos los datos son inventados. Hoy es miércoles 23-12-2026.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { catalogo } from '../src/lib/ejercicio/deportes.js'
import { unir } from '../src/lib/ejercicio/sesiones.js'
import * as per from '../src/lib/ejercicio/periodos.js'
import * as m from '../src/lib/ejercicio/modelo.js'
import * as fm from '../src/lib/ejercicio/formato.js'
import { descargar, tramos } from '../src/lib/ejercicio/carga.js'
import { apiDeEjemplo } from '../src/lib/ejercicio/ejemplo.js'
import { seGuarda } from '../src/lib/cacheApi.js'

const HOY = '2026-12-23'
let n = 0
const hc = (fecha, extra = {}) => ({
  origen: 'x', inicio: `${fecha}T08:00:${String(n++ % 60).padStart(2, '0')}Z`, fin: `${fecha}T08:30:00Z`, desfaseSeg: 3600, fecha,
  tipo: 70, titulo: null, etiqueta: null, duracionSeg: 1800, activoSeg: null, distanciaM: null, kcalActivas: null,
  kcalTotales: null, fcMedia: null, fcMaxima: null, segmentos: [], ...extra,
})
const nado = (fecha, extra = {}) => hc(fecha, { tipo: 74, ...extra })
const CAMPOS = ['enfoque', 'distanciaM', 'tiempoSeg', 'ritmoMedioSeg100m', 'swolf', 'largos', 'tiempoTotalSeg', 'pausadoSeg',
  'nadoEfectivoSeg', 'descansoSeg', 'ciclos', 'ciclosPorLargo', 'movBrazoPorLargo', 'mPorCiclo', 'cadenciaMedia', 'cadenciaMax',
  'pulsoMedio', 'mejorRitmoSeg100m', 'teAerobico', 'kcal']
const bit = (numero, fecha, extra = {}) => ({ ...Object.fromEntries(CAMPOS.map((c) => [c, null])), numero, fecha, ...extra })
const mes = per.periodo('mes', 0, HOY)

test('periodos: día, semana de lunes a domingo, mes y año', () => {
  assert.deepEqual([per.periodo('dia', -1, HOY).desde, per.periodo('dia', -1, HOY).etiqueta], ['2026-12-22', 'Martes 22 de diciembre'])
  const s = per.periodo('semana', 0, HOY)
  assert.deepEqual([s.desde, s.hasta, s.dias.length, s.etiqueta], ['2026-12-21', '2026-12-27', 7, '21 dic – 27 dic'])
  assert.deepEqual([mes.desde, mes.hasta, mes.dias.length, mes.etiqueta], ['2026-12-01', '2026-12-31', 31, 'diciembre 2026'])
  assert.deepEqual([per.periodo('mes', -12, HOY).etiqueta, per.periodo('anio', -3, HOY).desde], ['diciembre 2025', '2026-01-01'])
})

test('límites: ni antes del primer día con datos ni después de hoy; el año no se mueve', () => {
  assert.deepEqual(per.limites(mes, '2026-11-10'), { anterior: true, siguiente: false })
  assert.deepEqual(per.limites(per.periodo('mes', -1, HOY), '2026-11-10'), { anterior: false, siguiente: true })
  assert.deepEqual(per.limites(per.periodo('anio', 0, HOY), '2025-01-01'), { anterior: false, siguiente: false })
  assert.deepEqual(per.limites(mes, null), { anterior: false, siguiente: false })
})

test('desplazamiento del periodo que contiene una fecha', () => {
  assert.equal(per.desplazamientoDe('dia', '2026-12-20', HOY), -3)
  assert.equal(per.desplazamientoDe('semana', '2026-12-20', HOY), -1)
  assert.equal(per.desplazamientoDe('mes', '2025-12-31', HOY), -12)
})

test('la dirección guarda la pantalla y descarta lo que no vale', () => {
  const e = per.leerEstado(new URLSearchParams('vista=deporte&deporte=nat&periodo=semana&desplazamiento=-2&sesion=1&metrica=swolf'))
  assert.deepEqual(per.leerEstado(per.escribirEstado(e)), e)
  assert.equal(per.escribirEstado(per.leerEstado(new URLSearchParams())).toString(), '')
  const mal = per.leerEstado(new URLSearchParams('vista=deporte&deporte=texto%20libre&periodo=x&desplazamiento=5&metrica=ciclos'))
  assert.deepEqual([mal.vista, mal.deporte, mal.periodo, mal.desplazamiento, mal.metrica], ['resumen', null, 'mes', 0, 'ritmo'])
})

test('deportes: etiqueta o tipo, y los desconocidos sin texto en la dirección', () => {
  const c = catalogo(['Fuerza', 'Pádel', 'Caminata', 'Algo mío'])
  assert.deepEqual(['Fuerza', 'Pádel', 'Natación', 'Bicicleta estática', 'Algo mío', 'Caminata'].map(c.clave), ['fue', 'pad', 'nat', 'spi', 'x1', 'x2'])
  assert.equal(c.deportes.x1.nombre, 'Algo mío')
  const { sesiones } = unir([hc(HOY, { tipo: 0, etiqueta: 'Pádel' }), hc(HOY, { tipo: 0 })])
  assert.deepEqual(sesiones.map((s) => s.sp), ['pad', 'lib'])
})

test('solo Health Connect: sin ritmo ni técnica inventados', () => {
  const { sesiones } = unir([nado(HOY, { distanciaM: 1000, activoSeg: 1500, fcMedia: 120 })])
  assert.deepEqual([sesiones[0].distM, sesiones[0].fc, sesiones[0].bit, sesiones[0].deReloj], [1000, 120, null, true])
  const v = m.deporte(unir([nado(HOY, { distanciaM: 1000 })]), 'nat', per.periodo('dia', 0, HOY), HOY)
  assert.deepEqual(v.detalle.tecnica, [])
  assert.deepEqual(v.cifras.map((c) => c.v), ['30 min', '1000 m', '—', '—'])
})

test('solo bitácora: es una sesión normal con las cifras anotadas', () => {
  const datos = unir([], [bit(1, '2026-11-02', { distanciaM: 800, tiempoSeg: 1200, kcal: 150, swolf: 44 })])
  const s = datos.sesiones[0]
  assert.deepEqual([s.sp, s.durSeg, s.distM, s.kcal, s.fc, s.deReloj, s.tramos.length], ['nat', 1200, 800, 150, null, false, 0])
  const r = m.resumen(datos, per.periodo('mes', -1, HOY), HOY)
  assert.equal(r.heroe.n, 1)
  assert.deepEqual(r.deportes[0].datos.map((x) => x.v).slice(1), ['800 m', '—', '44'])
})

test('las dos fuentes: se unen por día y mandan según el dato', () => {
  const { sesiones } = unir(
    [nado(HOY, { duracionSeg: 2000, distanciaM: 1000, kcalActivas: 200, fcMedia: 130 })],
    [bit(7, HOY, { distanciaM: 1100, tiempoSeg: 1900, kcal: 250, swolf: 45, ritmoMedioSeg100m: 150 })])
  assert.equal(sesiones.length, 1)
  const s = sesiones[0]
  assert.deepEqual([s.durSeg, s.distM, s.kcal, s.bit.swolf, s.bit.numero], [2000, 1000, 200, 45, 7])
  assert.equal(unir([nado(HOY)], [bit(1, HOY, { distanciaM: 500 })]).sesiones[0].distM, 500)
})

test('varias el mismo día: se emparejan por orden y sobran las de la bitácora', () => {
  const tarde = nado(HOY, { inicio: `${HOY}T18:00:00Z` })
  const pronto = nado(HOY, { inicio: `${HOY}T07:00:00Z` })
  const { sesiones } = unir([tarde, pronto, hc(HOY)], [bit(3, HOY), bit(2, HOY), bit(4, HOY)])
  assert.deepEqual(sesiones.filter((s) => s.sp === 'nat').map((s) => [s.bit.numero, s.deReloj]).sort(), [[2, true], [3, true], [4, false]])
  assert.equal(sesiones.find((s) => s.sp === 'fue').bit, null)
})

const DATOS = unir(
  [hc('2026-12-01', { duracionSeg: 3600 }), hc('2026-12-21', { duracionSeg: 1800 }), hc('2026-12-22', { tipo: 37, duracionSeg: 7200, distanciaM: 9000 }),
    nado('2026-12-22', { duracionSeg: 1500, distanciaM: 1000 })],
  [bit(1, '2026-11-15', { distanciaM: 900, tiempoSeg: 1400, ritmoMedioSeg100m: 170, swolf: 48, ciclosPorLargo: 12 }),
    bit(2, '2026-12-22', { enfoque: 'Inventado', ritmoMedioSeg100m: 150, swolf: 44, ciclosPorLargo: 11, mPorCiclo: 2.2, cadenciaMedia: 20, cadenciaMax: 30, largos: 40, ciclos: 440, movBrazoPorLargo: 22 })])

test('resumen: cifras del periodo y tarjetas ordenadas por tiempo', () => {
  const r = m.resumen(DATOS, mes, HOY)
  assert.deepEqual([r.heroe.n, r.heroe.etiqueta], [4, 'entrenamientos en diciembre'])
  assert.deepEqual(r.heroe.cifras.map((c) => c.v), ['3 h 55 min', '10,0 km', '3 de 23'])
  assert.deepEqual(r.deportes.map((d) => [d.sp, d.cuantas, d.datos.map((x) => x.v).join(' | ')]), [
    ['sen', 1, '2 h 00 min | 9,0 km | — | —'], ['fue', 2, '1 h 30 min | — | — | —'], ['nat', 1, '25 min | 1,0 km | — | 44']])
  assert.deepEqual(r.deportes.map((d) => d.datos[3].l), ['Calorías', 'Calorías', 'SWOLF medio'])
  assert.equal(r.heroe.nota, 'Natación desde el 15 nov (bitácora). El resto de deportes, desde el 1 dic (Health Connect).')
  assert.deepEqual([r.celdas.length, r.hueco, r.lateral.items.length], [31, 1, 2])
  assert.equal(m.resumen(DATOS, mes, HOY, '2026-12-01').lateral.items.length, 1)
})

test('resumen: día, semana, año y periodo vacío', () => {
  assert.equal(m.resumen(DATOS, per.periodo('dia', 0, HOY), HOY).heroe.nota, 'Sin ejercicio este día.')
  assert.match(m.resumen(DATOS, per.periodo('semana', 0, HOY), HOY).heroe.nota, /Llevas 3; la semana sigue en curso/)
  const anio = m.resumen(DATOS, per.periodo('anio', 0, HOY), HOY)
  assert.deepEqual([anio.anio.meses.length, anio.anio.meses[10].desplazamiento, anio.anio.meses[0].segmentos.length, anio.lateral], [12, -1, 0, null])
  assert.deepEqual(anio.anio.meses[11].segmentos.map((g) => g.sp), ['nat', 'fue', 'sen'])
  assert.equal(anio.anio.meses[11].segmentos[2].titulo, 'Senderismo · 2 h 00 min')
  assert.deepEqual(anio.anio.leyenda.map((d) => d.sp), ['nat', 'fue', 'sen'])
  const vacio = m.resumen(DATOS, per.periodo('mes', -3, HOY), HOY)
  assert.deepEqual([vacio.heroe.n, vacio.deportes.length, vacio.lateral.items.length], [0, 0, 0])
  assert.equal(m.ultimoConDatos(DATOS.sesiones, per.periodo('mes', -3, HOY)), '2026-12-22')
})

test('tarjetas: variación frente al periodo anterior y subtítulo', () => {
  const de = (p) => Object.fromEntries(m.resumen(DATOS, p, HOY).deportes.map((d) => [d.sp, d.cambio?.texto ?? null]))
  // Natación y el resto empiezan en fechas distintas: antes de su inicio no hay comparación
  assert.deepEqual(de(mes), { sen: '—', fue: '—', nat: '▲ +2 min' })
  assert.deepEqual(de(per.periodo('anio', 0, HOY)), { sen: null, fue: null, nat: null })
  const semanas = unir([hc('2026-12-14', { duracionSeg: 3600 }), hc('2026-12-15', { tipo: 37, duracionSeg: 600 }), hc('2026-12-16', { tipo: 79, duracionSeg: 600 }),
    hc('2026-12-21', { duracionSeg: 600 }), hc('2026-12-22', { tipo: 37, duracionSeg: 9600 }), hc('2026-12-22', { tipo: 79, duracionSeg: 600 }),
    hc('2026-12-22', { etiqueta: 'Spinning', duracionSeg: 300 })])
  const r = m.resumen(semanas, per.periodo('semana', 0, HOY), HOY)
  assert.deepEqual(r.deportes.map((d) => d.cambio.texto).sort(), ['= igual', 'Nuevo', '▲ +2 h 30 min', '▼ −50 min'])
  assert.equal(r.ayuda, 'Ordenado por tiempo · ▲▼ frente a la semana anterior. Pulsa uno para ver su evolución.')
  assert.equal(r.deportes[0].titulo, `${r.deportes[0].parte} % del tiempo total del periodo · variación frente a la semana anterior`)
  assert.match(m.resumen(semanas, mes, HOY).ayuda, /▲▼ frente al mes anterior\./)
  assert.match(m.resumen(semanas, per.periodo('dia', 0, HOY), HOY).ayuda, /▲▼ frente al día anterior\./)
  assert.equal(m.resumen(semanas, per.periodo('anio', 0, HOY), HOY).ayuda, 'Ordenado por tiempo. Pulsa uno para ver su evolución.')
})

test('tarjetas: la mini-gráfica es por sesión, por día o por mes', () => {
  const largo = (tipo, off) => m.resumen(DATOS, per.periodo(tipo, off, HOY), HOY).deportes[0].mini.length
  assert.deepEqual([largo('dia', -1), largo('semana', 0), largo('mes', 0), largo('anio', 0)], [1, 7, 31, 12])
})

test('deporte: barras diarias, marcas y métricas', () => {
  const v = m.deporte(DATOS, 'nat', mes, HOY)
  assert.deepEqual([v.barras.length, v.barras[21].v, v.titulo], [31, '1000 m', 'Metros por día'])
  assert.deepEqual(v.marcas.map((x) => [x.l, x.v]), [
    ['Sesión más larga', '25 min'], ['Mayor distancia', '1000 m'], ['Mejor ritmo medio', '2:30 /100 m'], ['Mejor SWOLF', '44']])
  assert.deepEqual(v.cifras.map((c) => c.v), ['25 min', '1,0 km', '2:30 /100 m', '44'])
  assert.equal(m.deporte(DATOS, 'nat', per.periodo('anio', 0, HOY), HOY).barras.length, 12)
  assert.equal(m.deporte(DATOS, 'fue', mes, HOY).evolucion, undefined)
  assert.equal(m.deporte(DATOS, 'pad', mes, HOY), null)
})

test('línea de evolución: más arriba es mejor, salvo el sentido propio de cada métrica', () => {
  const nat = DATOS.sesiones.filter((s) => s.sp === 'nat')
  const y = (clave) => m.linea(nat, m.METRICAS.find((x) => x.clave === clave)).map((p) => p.y)
  assert.deepEqual(y('ritmo'), [75, 15])
  assert.deepEqual(y('cpl'), [75, 15])
  assert.deepEqual(y('mpc'), [15])
  assert.equal(y('cad').length, 1)
})

test('sesión: técnica con «brazadas», frente a la media y anterior/siguiente con días vacíos', () => {
  const v = m.deporte(DATOS, 'nat', per.periodo('dia', -1, HOY), HOY)
  assert.equal(v.sub, 'Martes 22 de diciembre · Sesión #2 · Inventado')
  assert.deepEqual(v.detalle.tecnica.map((t) => t.l), ['Vueltas (largos)', 'Brazadas', 'Brazadas por largo', 'Movimientos de brazo por largo', 'Metros por brazada', 'Cadencia media / máx.'])
  assert.equal(v.detalle.tecnica.at(-1).v, '20 / 30 brazadas/min')
  assert.deepEqual(v.detalle.comparativa, ['Duración: ▲ +1 min', 'Distancia: ▲ +50 m', 'Ritmo: ▼ −10 s/100 m (mejor)', 'SWOLF: ▼ −2,0 (mejor)', 'Brazadas por largo: ▼ −0,5 (mejor)'])
  assert.deepEqual([v.anterior.fecha, v.siguiente], ['2026-11-15', null])
  const vacio = m.deporte(DATOS, 'nat', per.periodo('dia', -20, HOY), HOY)
  assert.deepEqual([vacio.actual, vacio.anterior.fecha, vacio.siguiente.fecha], [null, '2026-11-15', '2026-12-22'])
})

test('anterior y siguiente van de sesión en sesión dentro del mismo día', () => {
  const datos = unir([hc(HOY, { inicio: `${HOY}T07:00:00Z` }), hc(HOY, { inicio: `${HOY}T19:00:00Z`, duracionSeg: 600 })])
  const v = m.deporte(datos, 'fue', per.periodo('dia', 0, HOY), HOY, 1)
  assert.deepEqual([v.actual.durSeg, v.anterior.durSeg, v.siguiente, v.filas.length], [600, 1800, null, 2])
})

test('tiempo de la sesión: tramos del reloj, si no los de la bitácora, si no nada', () => {
  const t = (tipo, a, b) => ({ tipo, inicio: `${HOY}T08:${a}:00Z`, fin: `${HOY}T08:${b}:00Z` })
  const conTramos = unir([nado(HOY, { segmentos: [t(62, '00', '06'), t(44, '06', '08'), t(62, '08', '09'), t(39, '09', '10')] })], [bit(1, HOY, { tiempoTotalSeg: 9999 })]).sesiones[0]
  const a = m.tiempoSesion(conTramos)
  assert.deepEqual(a.partes.map((p) => [p.clase, p.pct]), [['nado', 60], ['descanso', 20], ['nado', 10], ['pausa', 10]])
  assert.equal(a.texto, 'Total 10:00 · nadando 7:00 · descanso 2:00 · pausado en el borde 1:00')
  const deBitacora = unir([], [bit(1, HOY, { tiempoTotalSeg: 2000, pausadoSeg: 200 })]).sesiones[0]
  assert.deepEqual(m.tiempoSesion(deBitacora).partes.map((p) => [p.clase, p.pct]), [['nado', 90], ['pausa', 10]])
  assert.equal(m.tiempoSesion(unir([nado(HOY)]).sesiones[0]), null)
  assert.equal(m.tiempoSesion(unir([hc(HOY, { segmentos: [t(62, '00', '06')] })]).sesiones[0]), null)
})

test('nulos: ni 0 ni huecos en la técnica ni en la comparación', () => {
  const datos = unir([], [bit(1, HOY)])
  const v = m.deporte(datos, 'nat', per.periodo('dia', 0, HOY), HOY)
  assert.deepEqual([v.detalle.tecnica, v.detalle.comparativa, v.detalle.tiempo], [[], [], null])
  assert.deepEqual(v.cifras.map((c) => c.v), ['—', '—', '—'])
  assert.equal(m.resumen(datos, per.periodo('dia', 0, HOY), HOY).heroe.cifras[2].v, '—')
})

test('formatos', () => {
  assert.deepEqual([fm.duracion(4320), fm.duracion(2700), fm.km(1200), fm.km(850), fm.ritmo(132), fm.ritmo(null)],
    ['1 h 12 min', '45 min', '1,2 km', '850 m', '2:12 /100 m', '—'])
})

test('descarga: tramos de 5 años, todas las páginas y sigue sin la bitácora', async () => {
  assert.deepEqual(tramos('2015-01-01', HOY), [{ desde: '2015-01-01', hasta: '2019-12-31' }, { desde: '2020-01-01', hasta: '2024-12-31' }, { desde: '2025-01-01', hasta: HOY }])
  const leerSesiones = async ({ pagina }) => ({ sesiones: [pagina], hayMas: pagina < 2 })
  const falla = async () => { throw new Error('404') }
  const r = await descargar({ leerSesiones, leerNatacion: falla }, '2026-01-01', HOY)
  assert.deepEqual(r, { sesiones: [1, 2], bitacora: [] })
  assert.deepEqual((await descargar({ leerSesiones, leerNatacion: async () => '<html>' }, '2026-01-01', HOY)).bitacora, [])
  await assert.rejects(descargar({ leerSesiones: falla, leerNatacion: falla }, '2026-01-01', HOY))
})

test('sin bitácora no hay métricas de natación ni bloque de técnica', async () => {
  const api = apiDeEjemplo(HOY)
  const { sesiones } = await descargar({ ...api, leerNatacion: async () => { throw new Error() } }, '2025-01-01', HOY)
  const datos = unir(sesiones, [])
  const v = m.deporte(datos, 'nat', per.periodo('anio', 0, HOY), HOY)
  assert.equal(v.evolucion, undefined)
  assert.ok(v.marcas.every((x) => !/ritmo|SWOLF/.test(x.l)))
})

test('los datos de ejemplo unen las dos fuentes', async () => {
  const { sesiones, bitacora } = await descargar(apiDeEjemplo(HOY), '2025-01-01', HOY)
  assert.ok(bitacora.length > 5)
  assert.ok(unir(sesiones, bitacora).sesiones.some((s) => s.bit && s.deReloj))
})

test('en pantalla no aparece «ciclo»: ni en textos ni en el modelo', () => {
  const todo = JSON.stringify([m.METRICAS.map((x) => [x.l, x.ayuda, x.largo(2)]), m.tecnica(DATOS.sesiones.at(-1).bit), m.deporte(DATOS, 'nat', mes, HOY).barras.map((b) => [b.l, b.v, b.alt])])
  assert.ok(!/ciclo/i.test(todo))
  const carpeta = new URL('../src/components/ejercicio/', import.meta.url)
  const fuentes = [...readdirSync(carpeta).map((f) => new URL(f, carpeta)), new URL('../src/pages/Ejercicio.jsx', import.meta.url)]
  for (const f of fuentes) assert.ok(!/ciclo/i.test(readFileSync(f, 'utf8')), String(f))
})

test('las respuestas de ejercicio no se guardan en la caché del service worker', () => {
  const url = (ruta) => new URL(ruta, 'https://api.myafiappdomain.com')
  for (const r of ['/api/ejercicio/sesiones', '/api/ejercicio/diario', '/api/ejercicio/natacion?desde=2026-01-01']) assert.equal(seGuarda(url(r)), false, r)
})

test('con pausas se enseña el tiempo activo en sesiones, totales y comparativas', () => {
  const t = (tipo, de, a) => ({ tipo, inicio: `${HOY}T08:${de}Z`, fin: `${HOY}T08:${a}Z` })
  // 20 min de inicio a fin, 3 de pausa; entre tramos, 1 s sin clasificar
  const conPausas = nado(HOY, { duracionSeg: 1200, activoSeg: 1020, segmentos: [t(62, '00:00', '10:00'), t(39, '10:01', '13:01'), t(62, '13:01', '20:00')] })
  const sinActivo = hc('2026-12-22', { tipo: 74, duracionSeg: 1800 })
  const datos = unir([conPausas, sinActivo])
  assert.deepEqual(datos.sesiones.map((s) => s.durSeg), [1800, 1020])
  const s = datos.sesiones[1]
  assert.equal(m.tiempoSesion(s).texto, 'Total 20:00 · nadando 17:00 · pausado en el borde 3:00')
  const semana = per.periodo('semana', 0, HOY)
  assert.equal(m.resumen(datos, semana, HOY).heroe.cifras[0].v, '47 min')
  const vista = m.deporte(datos, 'nat', semana, HOY)
  assert.deepEqual([vista.cifras[0].v, vista.marcas[0].v], ['47 min', '30 min'])
  assert.ok(m.comparaConMedia(s, datos.sesiones).includes('Duración: ▼ −7 min'))
  const dia = m.deporte(datos, 'nat', per.periodo('dia', 0, HOY), HOY)
  assert.deepEqual([dia.cifras[0].v, dia.cifras[0].l], ['17 min', 'tiempo activo'])
})

test('las observaciones de la bitácora llegan al detalle de la natación', () => {
  const datos = unir([nado(HOY)], [bit(1, HOY, { observaciones: 'texto inventado' })])
  assert.equal(m.deporte(datos, 'nat', per.periodo('dia', 0, HOY), HOY).detalle.observaciones, 'texto inventado')
})

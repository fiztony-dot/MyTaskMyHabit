// La pestaña Resumen de la PWA: «cómo voy en este periodo». Es propia de la PWA (la web de MyFood tiene la suya),
// pero todas las cuentas salen de calc.js: aquí solo se elige qué enseñar.
import * as C from './calc.js'
import { botonesNutriente, cantidadDe, fechaDatos, tituloPeriodo } from './vistas.js'

const PERIODOS = [['semana', 'Semana'], ['mes', 'Mes'], ['trimestre', '3 meses'], ['anio', 'Año']]
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const entero = (v) => Math.round(v).toLocaleString('es-ES', { useGrouping: 'always' })
const decimal = (v) => (+v.toFixed(1)).toLocaleString('es-ES', { maximumFractionDigits: 1, useGrouping: 'always' })
const gramos = (v) => (v < 9.95 ? decimal(v) : entero(v))
const fmt = (t, o) => C.fecha(t).toLocaleDateString('es-ES', { timeZone: 'UTC', ...o })
const corta = (t) => fmt(t, { day: 'numeric', month: 'short' }).replace('.', '')
const hay = (v) => v !== null && v !== undefined

/** Con menos días terminados y anotados que estos, en cualquiera de los dos periodos, no se compara. */
export const MINIMO_COMPARAR = 3

// ---- gráfica ------------------------------------------------------------------------------
/** Una barra por día (semana y mes), por semana de lunes a domingo (3 meses) o por mes (año). */
export function barras(datos, periodo, desde, hasta, hoy) {
  const l = []
  const porDia = periodo === 'semana' || periodo === 'mes'
  for (const [a, b] of C.limites(periodo, desde, hasta)) {
    const contieneHoy = a <= hoy && hoy <= b
    let r = null
    let enCurso = false
    if (porDia) {
      if (a <= hoy) r = C.resumen(datos, a, a, hoy)
      enCurso = a === hoy
    } else if (a <= hoy) {
      // hoy no suma a una semana o un mes; si aún no hay otro día, se enseña él, en curso
      const fin = contieneHoy ? C.masDias(hoy, -1) : b
      if (fin >= a) r = C.resumen(datos, a, fin, hoy)
      if (contieneHoy && !r?.dias) {
        r = C.resumen(datos, hoy, hoy, hoy)
        enCurso = r.dias > 0
      }
    }
    const valor = r?.dias ? r.media('kcal') : null
    const meta = r && (r.dias || enCurso) ? r.objetivo('kcal') : null
    const marca = meta > 0 ? meta : null
    const fuera = !enCurso && valor !== null && marca !== null && !C.cumplido(valor, marca)
    l.push({
      desde: a, hasta: b, valor, marca, enCurso, futuro: a > hoy, fuera,
      etiqueta: periodo === 'anio' ? fmt(a, { month: 'narrow' }) : periodo === 'trimestre' ? corta(a) : periodo === 'semana' ? fmt(a, { weekday: 'short' }) : String(+a.slice(8)),
      nombre: periodo === 'anio' ? fmt(a, { month: 'long' }) : periodo === 'trimestre' ? `semana del ${corta(a)}` : corta(a),
      abre: porDia ? { ir: a } : { abre: periodo === 'anio' ? 'mes' : 'semana', t: a },
    })
  }
  return l
}

const atributos = (o) => Object.entries(o).map(([k, v]) => `data-${k}="${v}"`).join(' ')

function grafica(l, periodo) {
  const maximo = Math.max(1, ...l.map((b) => Math.max(b.valor ?? 0, b.marca ?? 0))) * 1.08
  const columnas = l.map((b, i) => {
    const signo = b.fuera ? '▲' : ''
    const estado = b.valor === null ? 'sin anotar'
      : `${entero(b.valor)} kcal${b.marca ? `, objetivo ${entero(b.marca)}${b.enCurso ? '' : b.fuera ? ', por encima' : ', dentro'}` : ''}`
    const titulo = esc(`${b.nombre}${b.enCurso ? ', en curso' : ''}${b.futuro ? '' : `: ${estado}`}`)
    const lado = i < 2 ? ' izq' : i > l.length - 3 ? ' der' : ''
    const dentro = `<span class="zona">
        ${b.valor === null ? '' : `<span class="barra ${!b.marca ? 'neutro' : b.fuera ? 'por-encima' : 'dentro'}" style="height:${(b.valor / maximo) * 100}%">${signo ? `<i class="signo">${signo}</i>` : ''}</span>`}
        ${b.marca ? `<span class="marca" style="bottom:${(b.marca / maximo) * 100}%"></span>` : ''}
        ${b.enCurso ? `<span class="en-curso-marca${lado}">en curso</span>` : ''}
      </span><small>${esc(b.etiqueta)}</small>`
    const clase = `col${b.enCurso ? ' en-curso' : ''}`
    return b.futuro ? `<div class="${clase}" title="${titulo}">${dentro}</div>`
      : `<button class="${clase}" ${atributos(b.abre)} title="${titulo}" aria-label="${titulo}">${dentro}</button>`
  })
  const nombre = periodo === 'anio' ? 'Calorías, media por mes' : periodo === 'trimestre' ? 'Calorías, media por semana' : 'Calorías por día'
  // la leyenda solo nombra lo que se ve
  const conBarra = l.filter((b) => b.valor !== null)
  const terminadas = conBarra.filter((b) => !b.enCurso)
  const leyenda = [
    terminadas.some((b) => b.marca && !b.fuera) && '<span><i class="dentro"></i>Cumplido (hasta +5 %)</span>',
    terminadas.some((b) => b.fuera) && '<span><i class="por-encima"></i>Por encima ▲</span>',
    conBarra.some((b) => !b.marca) && '<span><i class="neutro"></i>Sin objetivo</span>',
    l.some((b) => b.marca) && '<span>— Objetivo</span>',
    conBarra.some((b) => b.enCurso) && '<span><i class="dentro suave-hoy"></i>Hoy, en curso (más claro)</span>',
  ].filter(Boolean).join('')
  return `<section class="tarjeta mf-res-grafica"><h2>${nombre}</h2>
    <div class="grafica ${periodo}" role="group" aria-label="${nombre}">${columnas.join('')}</div>
    ${leyenda ? `<p class="leyenda">${leyenda}</p>` : ''}</section>`
}

// ---- cifras -------------------------------------------------------------------------------
const cifra = (titulo, valor, detalle = '', comparacion = '') => `<section class="tarjeta mf-cifra"><h2>${titulo}</h2>
  <p class="valor">${valor}</p><p class="gris">${detalle}</p>${comparacion ? `<p class="comparacion">${comparacion}</p>` : ''}</section>`

const diferencia = (d, formato, unidad, referencia) => {
  const n = Math.round(d)
  return n === 0 ? `Igual que ${referencia}` : `${formato(Math.abs(n))} ${Math.abs(n) === 1 ? unidad[0] : unidad[1]} ${n > 0 ? 'más' : 'menos'} que ${referencia}`
}

function peso(datos, r) {
  const l = datos.pesos.filter(([f]) => f >= r.desde && f <= r.hasta)
  const meta = datos.metaKg ? `meta ${decimal(datos.metaKg)} kg` : ''
  if (!l.length) return cifra('Peso', 'Sin datos', meta)
  const ultimo = l.at(-1)
  if (l.length === 1) return cifra('Peso', `${decimal(ultimo[1])} <span>kg</span>`, [`el ${corta(ultimo[0])}`, meta].filter(Boolean).join(' · '))
  const d = +(ultimo[1] - l[0][1]).toFixed(1)
  return cifra('Peso', `${d > 0 ? '+' : d < 0 ? '−' : '±'}${decimal(Math.abs(d))} <span>kg</span>`,
    [`último ${decimal(ultimo[1])} kg`, meta].filter(Boolean).join(' · '), `del ${corta(l[0][0])} al ${corta(ultimo[0])}`)
}

/** La comparación con y sin ejercicio: la tabla del periodo y, debajo, día a día. */
function comparacion(b) {
  const rojo = (pasa) => (pasa ? ' class="mf-bal-pasa"' : '')
  const fila = (nombre, sin, con, pasaSin, pasaCon) => `<tr><th scope="row">${nombre}</th><td${rojo(pasaSin)}>${sin}</td><td${rojo(pasaCon)}>${con}</td></tr>`
  const maximo = Math.max(1, ...b.porDia.map((d) => Math.max(d.comido, d.objetivo, d.neto))) * 1.05
  const alto = (v) => `${(Math.max(0, v) / maximo) * 100}%`
  const dias = b.porDia.map((d) => {
    const dicho = esc(`${corta(d.fecha)}: ${d.texto}`)
    return `<button type="button" class="mf-bal-dia" data-dicho="${dicho}" aria-label="${dicho}"><i class="comido${d.pasa ? ' pasa' : ''}" style="height:${alto(d.comido)}"></i><i class="objetivo" style="bottom:${alto(d.objetivo)}"></i><i class="neto${d.pasaNeto ? ' pasa' : ''}" style="bottom:${alto(d.neto)}"></i></button>`
  }).join('')
  const primero = b.porDia[0].fecha
  const ultimo = b.porDia.at(-1).fecha
  return `<span class="mf-bal-velo"></span><div class="mf-res-desglose" role="dialog" aria-label="Balance con y sin ejercicio">
    <div class="mf-res-titulo"><h2>Balance del periodo</h2><button type="button" class="mf-enlace mf-bal-cerrar">Cerrar</button></div>
    <p class="nota">${b.cuantos}, sin contar hoy. ${b.notaEjercicio}${b.notaTope ? ` ${b.notaTope}` : ''}</p>
    <table class="mf-bal-tabla"><thead><tr><td></td><th scope="col">Sin ejercicio</th><th scope="col">Con ejercicio</th></tr></thead><tbody>
      ${fila('Comido', entero(b.comidas), entero(b.comidas))}
      ${fila('Ejercicio', '—', b.ejercicio > 0 ? `−${entero(b.ejercicio)}` : '0')}
      ${fila('Neto', entero(b.sin.neto), entero(b.con.neto))}
      ${fila('Objetivo', entero(b.objetivo), entero(b.objetivo))}
      ${fila('Diferencia', b.sin.diferencia, b.con.diferencia, b.sin.pasa, b.con.pasa)}
      ${fila('Media al día', b.sin.media, b.con.media, b.sin.pasa, b.con.pasa)}</tbody></table>
    <div class="mf-bal-grafica${b.dias > 60 ? ' junta' : ''}">${dias}</div>
    <p class="mf-bal-fechas"><span>${corta(primero)}</span><span>${ultimo === primero ? '' : corta(ultimo)}</span></p>
    <p class="mf-bal-lectura" aria-live="polite">Pasa o pulsa un día para ver sus cifras.</p>
    <p class="mf-bal-leyenda"><span><i class="comido"></i>Comido</span><span><i class="neto"></i>Neto con ejercicio</span><span><i class="objetivo"></i>Objetivo</span><span><i class="comido pasa"></i>Pasa el objetivo en más de un 5 %</span></p></div>`
}

/** El balance, con la comparación encima al pulsarlo: las mismas cuentas y textos que en la app. */
function cifraBalance(datos, r, falta) {
  const b = C.balanceKcal(datos, r)
  if (!b) return cifra('Balance', ...falta)
  const [, numero, resto] = b.titular.match(/^([\d.]+) (.*)$/) ?? [null, b.titular, '']
  return `<details class="tarjeta mf-cifra mf-res-balance"><summary><h2>Balance</h2>
    <p class="valor">${numero}${resto ? ` <span>${resto}</span>` : ''}</p><p class="gris">${b.conEjercicio ?? b.cuantos}</p></summary>
    ${comparacion(b)}</details>`
}

function cifras(datos, r, previo, referencia, esperando) {
  const falta = esperando ? ['–', 'Desde mañana'] : ['Sin datos', '']
  const comparar = r.dias >= MINIMO_COMPARAR && previo.dias >= MINIMO_COMPARAR
  const calorias = () => {
    const titulo = 'Calorías, media diaria'
    const v = r.dias ? r.media('kcal') : null
    if (v === null) return cifra(titulo, ...falta)
    const m = r.objetivo('kcal')
    const antes = comparar ? previo.media('kcal') : null
    return cifra(titulo, `${entero(v)} <span>kcal</span>`, m > 0 ? `objetivo ${entero(m)} kcal` : 'sin objetivo',
      antes === null ? '' : diferencia(Math.round(v) - Math.round(antes), entero, ['kcal', 'kcal'], referencia))
  }
  const c = r.cumplidos()
  const a = previo.cumplidos()
  const pct = (x) => Math.round((x.dentro * 100) / x.de)
  const cumplidos = !c.de ? cifra('Días cumplidos', ...falta)
    : cifra('Días cumplidos', `${c.dentro} de ${c.de}`, `${pct(c)} % de los días${comparar && a.de ? `; ${referencia}, ${pct(a)} %` : ''}`)
  return `<div class="mf-cifras">${calorias()}${cifraBalance(datos, r, falta)}${cumplidos}${peso(datos, r)}</div>`
}

// ---- macros, alimentos y desviaciones ----------------------------------------------------
const MACROS = [['Proteínas', 'proteinas'], ['Hidratos', 'hidratos'], ['Grasas', 'grasas']]
const relleno = (fraccion, clase) => `<div class="fina"><span class="${clase}" style="width:${Math.min(100, Math.max(0, fraccion * 100))}%"></span></div>`

/** Qué parte de las calorías viene de cada macro, con la marca de su objetivo. */
function macrosPct(r) {
  const l = C.macrosEnPorcentaje(r)
  if (!l) return '<p class="nota">Sin datos.</p>'
  return l.map((m) => `<div class="macro"><div class="fila"><span class="crece">${m.nombre}</span><b>${m.pct} %</b>
      <span class="gris">${m.objetivo === null ? '' : `objetivo ${m.objetivo} %`}</span></div>
    <div class="mf-pct-barra"><div class="fina mf-con-marca"><span class="${m.pasa ? 'mf-pasa' : m.campo}" style="width:${m.pct}%"></span>${m.objetivo === null ? '' : `<i style="left:${m.objetivo}%"></i>`}</div>
    <small class="${m.pasa ? 'mf-res-pasa' : 'gris'}">${m.texto}</small></div></div>`).join('')
}

/** La tarjeta de Macros, en % de las calorías (de entrada) o en gramos. */
function macros(r, previo, referencia, vista) {
  const enGramos = vista === 'g'
  const comparar = r.dias >= MINIMO_COMPARAR && previo.dias >= MINIMO_COMPARAR
  const boton = (v, texto) => `<button data-macros="${v}" aria-pressed="${(v === 'g') === enGramos}">${texto}</button>`
  return `<section class="tarjeta mf-res-macros"><div class="fila mf-res-macros-titulo"><h2>Macros</h2><span class="gris">${enGramos ? 'media diaria' : 'de las calorías'}</span>
      <div class="selector" role="group" aria-label="Ver los macros en">${boton('pct', '%')}${boton('g', 'g')}</div></div>
    ${!enGramos ? macrosPct(r) : MACROS.map(([n, c]) => {
    const v = r.dias ? r.media(c) : null
    const m = r.dias ? r.objetivo(c) : null
    const pasa = m > 0 && v !== null && v > m && !C.macroDentro(v, m)
    const antes = c === 'proteinas' && comparar && v !== null ? previo.media(c) : null
    const notas = [
      pasa && `<span class="mf-res-pasa">${entero(Math.round(v) - Math.round(m))} g por encima</span>`,
      antes !== null && `<span class="gris">${diferencia(Math.round(v) - Math.round(antes), entero, ['g', 'g'], referencia)}</span>`,
    ].filter(Boolean).join(' · ')
    return `<div class="macro"><div class="fila"><span class="crece">${n}</span><b>${v === null ? 'Sin datos' : `${entero(v)} g`}</b>
        <span class="gris">${v === null ? '' : m > 0 ? `de ${entero(m)} g` : 'sin objetivo'}</span></div>${relleno(m > 0 && v !== null ? v / m : 0, c)}${notas ? `<small>${notas}</small>` : ''}</div>`
  }).join('')}</section>`
}

const APORTAN = C.NUTRIENTES.slice(0, 4) // calorías, proteínas, hidratos y grasas

function aportan(r, elegido) {
  const campo = APORTAN.some(([c]) => c === elegido) ? elegido : 'kcal'
  // con lo de hoy, como en Alimentos
  const con = r.conHoy()
  const top = con.aportaciones(campo).slice(0, 5)
  const mayor = Math.max(1e-9, ...top.map((a) => a.valor))
  return `<section class="tarjeta mf-res-aporta"><div class="mf-res-titulo"><h2>Lo que más aporta</h2>
      ${con.porDia.has(r.hoy) && r.enCurso ? '<span class="gris">incluye hoy</span>' : ''}${botonesNutriente(APORTAN, campo)}</div>
    <div class="mf-res-filas">${top.map((a) => `<button class="mf-fila-enlace" data-ver-alimento="${esc(a.clave)}"><span class="nombre" title="${esc(a.nombre)}">${esc(a.nombre)}</span><span class="fina"><span style="width:${(a.valor / mayor) * 100}%"></span></span><b>${cantidadDe(campo, a.valor)}</b><span class="gris pct">${a.pct} %</span></button>`).join('') || '<p class="nota">Sin datos.</p>'}</div></section>`
}

/** Lo que se sale: calorías por encima de su tope (+5 %), macros por su media (±10 %) y, del periodo entero, los límites y la fibra
 * con las mismas cuentas que Análisis. De lo que más a lo que menos. */
export function desviaciones(r, periodo = 'mes') {
  const l = []
  const miradas = []
  for (const [nombre, campo, unidad] of [['Calorías', 'kcal', 'kcal'], ...MACROS.map(([n, c]) => [n, c, 'g'])]) {
    const v = r.media(campo)
    const m = r.objetivo(campo)
    if (v === null || !(m > 0)) continue
    miradas.push(nombre.toLowerCase())
    if (campo === 'kcal' ? C.cumplido(v, m) : C.macroDentro(v, m)) continue
    const d = (v - m) / m
    l.push({ nombre, cuanto: Math.abs(d), texto: `${entero(Math.abs(Math.round(v) - Math.round(m)))} ${unidad} por ${d > 0 ? 'encima' : 'debajo'}`, de: `${entero(v)} de ${entero(m)} ${unidad}` })
  }
  const b = C.balance(r, periodo)
  for (const t of [...b.limitar, b.asegurar[0]]) {
    if (t.estado === 'sin') continue
    const nombre = t.id === 'azucares' ? 'Azúcares añadidos' : t.nombre
    miradas.push(nombre.toLowerCase())
    if (t.estado === 'bien') continue
    l.push({ nombre, cuanto: Math.abs(t.fraccion - 1), texto: t.lineas.find((x) => /faltan/i.test(x)) ?? t.etiqueta, de: 'en el periodo' })
  }
  return { miradas, lista: l.sort((a, b) => b.cuanto - a.cuanto).slice(0, 3) }
}

function desvios(r, periodo) {
  const { miradas, lista } = desviaciones(r, periodo)
  const cuerpo = lista.length
    ? lista.map((x) => `<button class="mf-fila-enlace" data-ver="analisis"><b class="nombre">${x.nombre}</b><span class="que">${x.texto}</span><span class="gris">${x.de}</span></button>`).join('')
    : `<p>${miradas.length ? `Todo está dentro: ${miradas.join(', ').replace(/, ([^,]+)$/, ' y $1')}.` : 'Sin datos.'}</p>`
  return `<section class="tarjeta mf-res-desvios"><div class="mf-res-titulo"><h2>En qué te desvías</h2><button class="mf-enlace" data-ver="analisis">Ver Análisis</button></div>
    <div class="mf-res-filas">${cuerpo}</div></section>`
}

// ---- la pantalla --------------------------------------------------------------------------
function lineaHoy(datos, hoy) {
  const r = C.resumen(datos, hoy, hoy, hoy)
  const kcal = r.kcalDe(hoy)
  const m = r.meta(hoy).kcal
  const texto = kcal === null ? 'sin datos todavía' : m > 0 ? `${entero(kcal)} de ${entero(m)} kcal` : `${entero(kcal)} kcal, sin objetivo`
  return `<p class="mf-res-hoy"><span>Hoy, en curso: <b>${texto}</b></span><button class="mf-enlace" data-ir="${hoy}">Ver en Diario</button></p>`
}

export function resumenHtml(datos, vista, hoy) {
  fechaDatos(datos, hoy) // los títulos de vistas.js dependen del día en curso
  const { periodo, ancla } = vista
  const [a, b] = C.rango(periodo, ancla)
  const r = C.resumen(datos, a, b, hoy)
  const [x, y] = C.rango(periodo, C.mover(periodo, ancla, -1))
  const previo = C.resumen(datos, x, y, hoy)
  const referencia = { semana: 'la semana anterior', mes: `en ${fmt(x, { month: 'long' })}`, trimestre: 'en los 3 meses anteriores', anio: 'el año anterior' }[periodo]
  const actual = a <= hoy && hoy <= b
  const final = r.dias ? `<div class="mf-res-final">${aportan(r, vista.nutriente)}${desvios(r, periodo)}</div>`
    : `<p class="tarjeta mf-res-vacio">${actual ? 'Lo que más aporta y en qué te desvías aparecerán cuando termine el primer día.' : 'No anotaste nada en este periodo.'}</p>`
  return `<div class="periodo">
      <button class="flecha" data-mover="-1" aria-label="Periodo anterior">‹</button><h2 title="${C.textoFechas(a, b, hoy)}">${tituloPeriodo(periodo, ancla)}</h2>
      <button class="flecha" data-mover="1" aria-label="Periodo siguiente" ${b >= hoy ? 'disabled' : ''}>›</button>
      <span class="gris">${C.recuento(r)}</span>
      ${actual ? lineaHoy(datos, hoy) : ''}
      <div class="selector" role="group" aria-label="Periodo">${PERIODOS.map(([k, n]) => `<button data-periodo="${k}" aria-pressed="${k === periodo}">${n}</button>`).join('')}</div></div>
    ${cifras(datos, r, previo, referencia, actual && !r.dias)}
    <div class="mf-res-medio">${grafica(barras(datos, periodo, a, b, hoy), periodo)}${macros(r, previo, referencia, vista.macros)}</div>
    ${final}`
}

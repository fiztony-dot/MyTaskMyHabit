// Lo que pinta cada pantalla, calculado a partir de las sesiones unidas. Funciones puras; los textos y los
// cálculos siguen el diseño aprobado. Los gráficos solo cambian de escala aquí.

import { DIAS, MESES, MESES_CORTOS, SIN, decimal, diaBreve, diaCorto, diaLargo, distanciaSesion, duracion, km, mayuscula, nombreDia, reloj, ritmo } from './formato.js'
import { desplazamientoDe, periodo } from './periodos.js'
import { DEPORTES } from './deportes.js'

export const OBJETIVO_SEMANAL = 4

const suma = (lista, f) => lista.reduce((t, x) => t + (f(x) ?? 0), 0)
const media = (lista, f) => {
  const v = lista.map(f).filter((x) => x != null && x > 0)
  return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null
}
const enPeriodo = (sesiones, p) => sesiones.filter((s) => s.fecha >= p.desde && s.fecha <= p.hasta)
const del = (lista, fecha) => lista.filter((s) => s.fecha === fecha)
const unidad = (n, uno, varios) => (n === 1 ? uno : varios)
export const primerDia = (sesiones) => sesiones[0]?.fecha ?? null

// El año solo se escribe si no es el actual
const diaConAnio = (f, hoy) => `${diaCorto(f)}${f.slice(0, 4) === hoy.slice(0, 4) ? '' : ` ${f.slice(0, 4)}`}`

function nota(sesiones, hoy) {
  const dia = (f) => diaConAnio(f, hoy)
  const bit = sesiones.find((s) => s.bit)?.fecha
  if (!bit) {
    const primero = primerDia(sesiones)
    return primero ? `Datos desde el ${dia(primero)} (Health Connect).` : ''
  }
  const resto = sesiones.find((s) => s.deReloj && s.sp !== 'nat')?.fecha
  return `Natación desde el ${dia(bit)} (bitácora).${resto ? ` El resto de deportes, desde el ${dia(resto)} (Health Connect).` : ''}`
}

function heroe(sesiones, ps, p, hoy) {
  const n = ps.length
  const tiempo = duracion(suma(ps, (s) => s.durSeg))
  const metros = suma(ps, (s) => s.distM)
  const distancia = { v: metros ? km(metros) : SIN, l: 'distancia' }
  const primero = primerDia(sesiones)
  if (p.tipo === 'dia') {
    const kcal = ps.some((s) => s.kcal != null) ? `${Math.round(suma(ps, (s) => s.kcal))} kcal` : SIN
    return {
      n, etiqueta: `${unidad(n, 'entrenamiento', 'entrenamientos')} ${p.off === 0 ? 'hoy' : 'ese día'}`,
      cifras: [{ v: tiempo, l: 'tiempo' }, distancia, { v: kcal, l: 'calorías' }],
      nota: n ? '' : 'Sin ejercicio este día.',
    }
  }
  if (p.tipo === 'anio') {
    return {
      n, etiqueta: `${unidad(n, 'entrenamiento', 'entrenamientos')} en ${p.etiqueta}`,
      cifras: [{ v: tiempo, l: 'tiempo' }, distancia, { v: primero ? diaConAnio(primero, hoy) : SIN, l: 'el histórico empieza' }],
      nota: nota(sesiones, hoy),
    }
  }
  const transcurridos = p.dias.filter((d) => d <= hoy && primero != null && d >= primero).length
  const cuando = p.tipo === 'semana' ? (p.off === 0 ? 'esta semana' : 'esa semana') : `en ${MESES[Number(p.desde.slice(5, 7)) - 1]}`
  return {
    n, etiqueta: `${unidad(n, 'entrenamiento', 'entrenamientos')} ${cuando}`,
    cifras: [{ v: tiempo, l: 'tiempo' }, distancia, { v: `${new Set(ps.map((s) => s.fecha)).size} de ${transcurridos}`, l: 'días con ejercicio' }],
    nota: p.tipo === 'semana'
      ? `Objetivo semanal: ${OBJETIVO_SEMANAL} entrenamientos. Llevas ${n}${p.off === 0 ? '; la semana sigue en curso.' : '.'}`
      : nota(sesiones, hoy),
  }
}

// Primer día de cada fuente: la natación llega desde antes que el resto de deportes
const inicioDe = (sesiones, sp) => sesiones.find((s) => (s.sp === 'nat') === (sp === 'nat'))?.fecha ?? null

/** La variación de tiempo frente al periodo anterior; «—» si ese periodo es anterior a los datos. */
function variacion(sesiones, sp, tiempo, antes) {
  const inicio = inicioDe(sesiones, sp)
  if (inicio == null || antes.hasta < inicio) return { texto: SIN, signo: 0 }
  const previas = enPeriodo(sesiones, antes).filter((s) => s.sp === sp)
  if (previas.length === 0) return { texto: 'Nuevo', signo: 0 }
  const min = Math.round((tiempo - suma(previas, (s) => s.durSeg)) / 60)
  if (min === 0) return { texto: '= igual', signo: 0 }
  return { texto: `${min > 0 ? '▲ +' : '▼ −'}${duracion(Math.abs(min) * 60)}`, signo: Math.sign(min) }
}

const FRENTE_A = { dia: 'frente al día anterior', semana: 'frente a la semana anterior', mes: 'frente al mes anterior' }

/** Una barra por sesión (día), por día (semana y mes) o por mes (año), en tanto por uno de la mayor. */
function mini(lista, p) {
  const grupos = p.tipo === 'dia' ? lista.map((s) => [s])
    : p.tipo === 'anio' ? MESES.map((_, i) => lista.filter((s) => Number(s.fecha.slice(5, 7)) === i + 1))
      : p.dias.map((d) => del(lista, d))
  const tiempos = grupos.map((g) => suma(g, (s) => s.durSeg))
  const max = Math.max(1, ...tiempos)
  return tiempos.map((t) => t / max)
}

function tarjetas(sesiones, ps, deportes, p, hoy) {
  const total = suma(ps, (s) => s.durSeg)
  const antes = p.tipo === 'anio' ? null : periodo(p.tipo, p.off - 1, hoy)
  const grupos = [...new Set(ps.map((s) => s.sp))].map((sp) => ({ sp, lista: ps.filter((s) => s.sp === sp) }))
  return grupos
    .map((g) => ({ ...g, tiempo: suma(g.lista, (s) => s.durSeg) }))
    .sort((a, b) => b.tiempo - a.tiempo)
    .map(({ sp, lista, tiempo }) => {
      const metros = suma(lista, (s) => s.distM)
      const fc = media(lista, (s) => s.fc)
      const swolf = media(lista, (s) => s.bit?.swolf)
      const kcal = suma(lista, (s) => s.kcal)
      const parte = total ? Math.round((tiempo / total) * 100) : 0
      return {
        sp, nombre: deportes[sp].nombre, color: deportes[sp].color, cuantas: lista.length,
        unidad: unidad(lista.length, 'sesión', 'sesiones'), parte,
        datos: [
          { l: 'Tiempo', v: duracion(tiempo) },
          { l: 'Distancia', v: metros > 0 ? km(metros) : SIN },
          { l: 'Pulso medio', v: fc ? `${Math.round(fc)} ppm` : SIN },
          sp === 'nat' ? { l: 'SWOLF medio', v: swolf ? String(Math.round(swolf)) : SIN } : { l: 'Calorías', v: kcal > 0 ? `${Math.round(kcal)} kcal` : SIN },
        ],
        mini: mini(lista, p),
        ultima: `Última: ${diaBreve(lista.at(-1).fecha)}`,
        cambio: antes && variacion(sesiones, sp, tiempo, antes),
        titulo: `${parte} % del tiempo total del periodo${antes ? ` · variación ${FRENTE_A[p.tipo]}` : ''}`,
      }
    })
}

/** El año: una barra por mes, partida por deporte. [parte] es la altura frente al mes con más tiempo. */
function porMeses(ps, deportes, hoy) {
  const orden = Object.keys(DEPORTES)
  const posicion = (sp) => (orden.includes(sp) ? orden.indexOf(sp) : orden.length)
  const presentes = [...new Set(ps.map((s) => s.sp))].sort((a, b) => posicion(a) - posicion(b) || a.localeCompare(b))
  const grupos = MESES.map((_, i) => ps.filter((s) => Number(s.fecha.slice(5, 7)) === i + 1))
  const max = Math.max(1, ...grupos.map((l) => suma(l, (s) => s.durSeg)))
  const meses = grupos.map((lista, i) => {
    const segmentos = presentes
      .map((sp) => ({ sp, t: suma(lista.filter((s) => s.sp === sp), (s) => s.durSeg) }))
      .filter((g) => g.t > 0)
      .map((g) => ({ sp: g.sp, color: deportes[g.sp].color, parte: g.t / max, titulo: `${deportes[g.sp].nombre} · ${duracion(g.t)}` }))
    const total = lista.length ? duracion(suma(lista, (s) => s.durSeg)) : ''
    return {
      l: MESES_CORTOS[i], v: total, segmentos,
      alt: `${MESES[i]}: ${lista.length ? [total, ...segmentos.map((g) => g.titulo)].join(', ') : 'sin datos'}`,
      desplazamiento: lista.length ? desplazamientoDe('mes', lista[0].fecha, hoy) : null,
    }
  })
  return { meses, leyenda: presentes.map((sp) => ({ sp, nombre: deportes[sp].nombre, color: deportes[sp].color })) }
}

/** [elegido]: el día pulsado en el calendario; si no vale, el último con sesiones. */
export function resumen({ sesiones, deportes }, p, hoy, elegido = null) {
  const ps = enPeriodo(sesiones, p)
  const conDatos = p.tipo === 'anio' ? [...new Set(ps.map((s) => s.fecha))] : p.dias.filter((d) => ps.some((s) => s.fecha === d))
  const dia = p.tipo === 'dia' ? p.desde : p.dias.includes(elegido) ? elegido : conDatos.at(-1) ?? null
  const delDia = dia ? del(ps, dia) : []

  const celdas = p.tipo === 'semana' || p.tipo === 'mes' ? p.dias.map((d) => {
    const suyas = del(ps, d)
    return {
      fecha: d, num: Number(d.slice(8)), elegido: d === dia, hoy: d === hoy, futuro: d > hoy,
      alt: `${diaLargo(d)}: ${suyas.length ? `${suyas.length} ${unidad(suyas.length, 'sesión', 'sesiones')}, ${[...new Set(suyas.map((s) => deportes[s.sp].nombre))].join(', ')}` : 'sin ejercicio'}`,
      total: suyas.length ? duracion(suma(suyas, (s) => s.durSeg)) : '',
      items: suyas.map((s) => ({
        id: s.id, color: deportes[s.sp].color,
        texto: `${s.sp === 'lib' ? 'Libre' : deportes[s.sp].nombre} · ${duracion(s.durSeg)}`,
      })),
    }
  }) : []
  const hueco = p.tipo === 'mes' ? (DIAS.indexOf(nombreDia(p.desde)) + 6) % 7 : 0

  const anio = p.tipo === 'anio' ? porMeses(ps, deportes, hoy) : null

  return {
    heroe: heroe(sesiones, ps, p, hoy),
    deportes: tarjetas(sesiones, ps, deportes, p, hoy),
    ayuda: `Ordenado por tiempo${FRENTE_A[p.tipo] ? ` · ▲▼ ${FRENTE_A[p.tipo]}` : ''}. Pulsa uno para ver su evolución.`,
    hueco, celdas, anio,
    // En el año no hay panel: la gráfica ocupa todo el ancho
    lateral: anio ? null : {
      titulo: dia ? mayuscula(diaLargo(dia)) : 'Elige un día',
      vacio: dia ? 'Sin ejercicio este día.' : 'No hay sesiones en este periodo.',
      items: delDia.map((s) => ({
        id: s.id, sesion: s, color: deportes[s.sp].color, nombre: deportes[s.sp].nombre,
        detalle: [duracion(s.durSeg), s.distM > 0 ? distanciaSesion(s) : null, s.fc ? `${s.fc} ppm` : null].filter(Boolean).join(' · '),
      })),
    },
  }
}

// ── Deporte ──────────────────────────────────────────────────────────────────

/** [bajo]: el valor más bajo va arriba. */
export const METRICAS = [
  { clave: 'ritmo', l: 'Ritmo', de: (s) => s.bit?.ritmoMedioSeg100m, corto: reloj, largo: (v) => `${reloj(v)} por 100 metros`, bajo: true, ayuda: 'Más arriba es más rápido (min por 100 m).' },
  { clave: 'swolf', l: 'SWOLF', de: (s) => s.bit?.swolf, corto: (v) => String(Math.round(v)), largo: (v) => `SWOLF ${Math.round(v)}`, bajo: true, ayuda: 'Más arriba es mejor: menos SWOLF.' },
  { clave: 'cpl', l: 'Brazadas por largo', de: (s) => s.bit?.ciclosPorLargo, corto: (v) => decimal(v, 1), largo: (v) => `${decimal(v, 1)} brazadas por largo`, bajo: true, ayuda: 'Más arriba son menos brazadas por largo.' },
  { clave: 'mpc', l: 'Metros por brazada', de: (s) => s.bit?.mPorCiclo, corto: (v) => decimal(v, 2), largo: (v) => `${decimal(v, 2)} metros por brazada`, bajo: false, ayuda: 'Más arriba son más metros por brazada.' },
  { clave: 'cad', l: 'Cadencia', de: (s) => s.bit?.cadenciaMedia, corto: (v) => String(Math.round(v)), largo: (v) => `${Math.round(v)} brazadas por minuto`, bajo: false, ayuda: 'Brazadas por minuto, según Zepp. Sin mejor ni peor.' },
]

/** Puntos de la línea: x e y en tanto por ciento del hueco, con el eje ajustado al mínimo y máximo. */
export function linea(lista, metrica) {
  const con = lista.filter((s) => metrica.de(s) != null)
  const valores = con.map(metrica.de)
  const min = Math.min(...valores)
  const max = Math.max(...valores)
  return con.map((s, i) => {
    const v = valores[i]
    const t = (metrica.bajo ? v - min : max - v) / (max - min || 1)
    return { sesion: s, x: ((i + 0.5) / con.length) * 100, y: 15 + t * 60, v: metrica.corto(v), fecha: diaCorto(s.fecha), alt: `${diaLargo(s.fecha)}: ${metrica.largo(v)}` }
  })
}

function marcas(todas, nat) {
  const primera = (lista, orden) => [...lista].sort(orden)[0]
  const marca = (l, s, v) => (s ? { l, v, d: diaBreve(s.fecha), sesion: s } : null)
  const larga = primera(todas.filter((s) => s.durSeg != null), (a, b) => b.durSeg - a.durSeg)
  const lejos = primera(todas.filter((s) => s.distM > 0), (a, b) => b.distM - a.distM)
  const rapida = nat ? primera(todas.filter((s) => s.bit?.ritmoMedioSeg100m), (a, b) => a.bit.ritmoMedioSeg100m - b.bit.ritmoMedioSeg100m) : null
  const swolf = nat ? primera(todas.filter((s) => s.bit?.swolf), (a, b) => a.bit.swolf - b.bit.swolf || b.fecha.localeCompare(a.fecha)) : null
  return [
    marca('Sesión más larga', larga, duracion(larga?.durSeg)),
    marca('Mayor distancia', lejos, lejos && distanciaSesion(lejos)),
    marca('Mejor ritmo medio', rapida, ritmo(rapida?.bit.ritmoMedioSeg100m)),
    marca('Mejor SWOLF', swolf, String(swolf?.bit.swolf)),
  ].filter(Boolean)
}

function barras(todas, lista, p, hoy, nat) {
  const valor = (l) => (nat ? suma(l, (s) => s.distM) : suma(l, (s) => s.durSeg))
  const texto = (v) => (nat ? `${Math.round(v)} m` : duracion(v))
  const que = nat ? 'Metros' : 'Duración'
  let grupos, titulo, ayuda
  if (p.tipo === 'anio') {
    grupos = MESES_CORTOS.map((l, i) => {
      const suyas = todas.filter((s) => s.fecha.slice(0, 4) === p.etiqueta && Number(s.fecha.slice(5, 7)) === i + 1)
      return { l, lista: suyas, alt: MESES[i], desplazamiento: suyas.length ? desplazamientoDe('mes', suyas[0].fecha, hoy) : null }
    })
    titulo = `${que} por mes`
    ayuda = 'Pulsa un mes para verlo en detalle.'
  } else {
    grupos = p.dias.map((d) => {
      const suyas = del(lista, d)
      return { l: p.tipo === 'semana' ? nombreDia(d).slice(0, 3) : String(Number(d.slice(8))), lista: suyas, alt: diaLargo(d), sesion: suyas[0] ?? null }
    })
    titulo = `${que} por día`
    ayuda = 'La mejor, en color fuerte. Pulsa una barra para abrir la sesión.'
  }
  const valores = grupos.map((g) => valor(g.lista))
  const max = Math.max(1, ...valores)
  const apretadas = grupos.length > 14
  return {
    titulo, ayuda, apretadas,
    barras: grupos.map((g, i) => ({
      l: g.l, desplazamiento: g.desplazamiento, sesion: g.sesion,
      v: valores[i] > 0 && (!apretadas || valores[i] === max) ? texto(valores[i]) : '',
      alt: `${g.alt}: ${valores[i] > 0 ? texto(valores[i]) : 'sin sesiones'}`,
      alto: valores[i] > 0 ? Math.max(0.06, valores[i] / max) : 0, mejor: valores[i] === max,
    })),
  }
}

// ── Sesión ───────────────────────────────────────────────────────────────────

function compara(lista, etiqueta, valor, f, decimales, unidadTxt, bajo) {
  const m = media(lista, f)
  if (valor == null || valor <= 0 || m == null) return null
  const d = valor - m
  if (Math.abs(d) < Math.pow(10, -decimales) / 2) return `${etiqueta}: igual a tu media`
  const mejor = bajo != null && (bajo ? d < 0 : d > 0)
  return `${etiqueta}: ${d > 0 ? '▲ +' : '▼ −'}${decimal(Math.abs(d), decimales)}${unidadTxt ? ` ${unidadTxt}` : ''}${mejor ? ' (mejor)' : ''}`
}

export function comparaConMedia(s, todas) {
  const nat = s.sp === 'nat'
  const bit = (campo) => (x) => x.bit?.[campo]
  return [
    compara(todas, 'Duración', s.durSeg / 60, (x) => x.durSeg / 60, 0, 'min', null),
    nat && compara(todas, 'Distancia', s.distM, (x) => x.distM, 0, 'm', null),
    nat && compara(todas, 'Ritmo', s.bit?.ritmoMedioSeg100m, bit('ritmoMedioSeg100m'), 0, 's/100 m', true),
    nat && compara(todas, 'SWOLF', s.bit?.swolf, bit('swolf'), 1, '', true),
    nat && compara(todas, 'Brazadas por largo', s.bit?.ciclosPorLargo, bit('ciclosPorLargo'), 1, '', true),
    !nat && s.distM > 0 && compara(todas, 'Distancia', s.distM / 1000, (x) => x.distM / 1000, 1, 'km', null),
    compara(todas, 'Pulso medio', s.fc, (x) => x.fc, 0, 'ppm', null),
  ].filter(Boolean)
}

export function tecnica(bit) {
  if (!bit) return []
  const dato = (l, v, texto = String) => (v == null ? null : { l, v: texto(v) })
  return [
    dato('Vueltas (largos)', bit.largos),
    dato('Brazadas', bit.ciclos),
    dato('Brazadas por largo', bit.ciclosPorLargo, (v) => decimal(v, 2)),
    dato('Movimientos de brazo por largo', bit.movBrazoPorLargo, (v) => decimal(v, 1)),
    dato('Metros por brazada', bit.mPorCiclo, (v) => decimal(v, 2)),
    dato('Cadencia media / máx.', bit.cadenciaMedia, (v) => `${v}${bit.cadenciaMax != null ? ` / ${bit.cadenciaMax}` : ''} brazadas/min`),
    dato('Ritmo óptimo', bit.mejorRitmoSeg100m, ritmo),
    dato('TE aeróbico', bit.teAerobico, (v) => decimal(v, 1)),
  ].filter(Boolean)
}

const CLASE_TRAMO = { 39: 'pausa', 44: 'descanso' }
const NOMBRE_TRAMO = { nado: 'nadando', descanso: 'descanso', pausa: 'pausado en el borde' }

/**
 * La barra de tiempo de una natación: los tramos del reloj y, si no los hay, los tiempos anotados en la
 * bitácora. Sin ninguno, null: no se dibuja nada.
 */
export function tiempoSesion(s) {
  if (s.sp !== 'nat') return null
  let partes = s.tramos
    .map((t) => ({ clase: CLASE_TRAMO[t.tipo] ?? 'nado', seg: (Date.parse(t.fin) - Date.parse(t.inicio)) / 1000 }))
    .filter((t) => t.seg > 0)
  let total = partes.reduce((t, x) => t + x.seg, 0)
  if (!partes.length) {
    const b = s.bit
    if (!b?.tiempoTotalSeg) return null
    total = b.tiempoTotalSeg
    const descanso = b.descansoSeg ?? 0
    const pausa = b.pausadoSeg ?? 0
    const nado = b.nadoEfectivoSeg ?? total - pausa - descanso
    partes = [{ clase: 'nado', seg: nado }, { clase: 'descanso', seg: descanso }, { clase: 'pausa', seg: pausa }].filter((t) => t.seg > 0)
  }
  const suma1 = (clase) => partes.filter((t) => t.clase === clase).reduce((t, x) => t + x.seg, 0)
  // Con el tiempo activo del reloj, las cifras salen de él: entre tramos quedan huecos de segundos
  const delReloj = s.tramos.length > 0 && s.activoSeg != null && s.totalSeg != null
  const cifra = delReloj
    ? { nado: s.activoSeg, descanso: suma1('descanso'), pausa: Math.max(0, s.totalSeg - s.activoSeg - suma1('descanso')) }
    : { nado: suma1('nado'), descanso: suma1('descanso'), pausa: suma1('pausa') }
  const de = (clase) => cifra[clase]
  return {
    partes: partes.map((t) => ({ clase: t.clase, pct: (t.seg / total) * 100 })),
    texto: [`Total ${reloj(delReloj ? s.totalSeg : total)}`, ...['nado', 'descanso', 'pausa'].filter((c) => de(c) > 0).map((c) => `${NOMBRE_TRAMO[c]} ${reloj(de(c))}`)].join(' · '),
  }
}

function detalle(todas, s) {
  const nat = s.sp === 'nat'
  const cifras = [{ v: duracion(s.durSeg), l: s.totalSeg > s.durSeg ? 'tiempo activo' : 'duración' }]
  if (s.distM > 0) cifras.push({ v: distanciaSesion(s), l: 'distancia' })
  if (nat) cifras.push({ v: ritmo(s.bit?.ritmoMedioSeg100m), l: 'ritmo medio' }, { v: s.bit?.swolf != null ? String(s.bit.swolf) : SIN, l: 'SWOLF' })
  if (s.fc) cifras.push({ v: `${s.fc} ppm`, l: 'pulso medio' })
  if (s.kcal) cifras.push({ v: `${Math.round(s.kcal)} kcal`, l: 'calorías' })
  return { cifras, observaciones: s.bit?.observaciones ?? null, tecnica: nat ? tecnica(s.bit) : [], comparativa: comparaConMedia(s, todas), tiempo: tiempoSesion(s) }
}

/** La vista de un deporte en el periodo. En «día» es el detalle de la sesión número [indice] de ese día. */
export function deporte({ sesiones, deportes }, sp, p, hoy, indice = 0, claveMetrica = 'ritmo') {
  const todas = sesiones.filter((s) => s.sp === sp)
  if (!todas.length) return null
  const nat = sp === 'nat'
  const lista = enPeriodo(todas, p)
  const n = lista.length
  const tiempo = suma(lista, (s) => s.durSeg)
  const metros = suma(lista, (s) => s.distM)
  const cuando = p.tipo === 'dia' ? (p.off === 0 ? 'hoy' : 'ese día')
    : p.tipo === 'semana' ? (p.off === 0 ? 'esta semana' : 'esa semana') : `en ${p.etiqueta}`

  const cifras = [{ v: duracion(tiempo), l: 'tiempo' }]
  if (nat || metros > 0) cifras.push({ v: metros ? km(metros) : SIN, l: 'distancia' })
  else cifras.push({ v: n ? String(n) : SIN, l: unidad(n, 'sesión', 'sesiones') })
  if (nat) {
    const r = media(lista, (s) => s.bit?.ritmoMedioSeg100m)
    const w = media(lista, (s) => s.bit?.swolf)
    cifras.push({ v: ritmo(r), l: 'ritmo medio' }, { v: w ? String(Math.round(w)) : SIN, l: 'SWOLF medio' })
  } else cifras.push({ v: n ? duracion(tiempo / n) : SIN, l: 'duración media' })

  const vista = {
    sp, nombre: deportes[sp].nombre, color: deportes[sp].color, nat,
    sub: `${n} ${unidad(n, 'sesión', 'sesiones')} ${cuando}. Último dato: ${diaBreve(todas.at(-1).fecha)}.`,
    cifras,
    filas: [...lista].reverse().map((s) => ({
      id: s.id, sesion: s, fecha: mayuscula(diaLargo(s.fecha)), dur: duracion(s.durSeg), dist: distanciaSesion(s),
      fc: nat ? (s.bit?.swolf != null ? `SWOLF ${s.bit.swolf}` : SIN) : s.fc ? `${s.fc} ppm` : SIN,
      kcal: s.kcal ? `${Math.round(s.kcal)} kcal` : SIN,
    })),
  }

  if (p.tipo === 'dia') {
    const actual = lista[Math.min(indice, n - 1)] ?? null
    // Anterior y siguiente van de sesión en sesión, haya los días vacíos que haya
    const i = actual ? todas.indexOf(actual) : -1
    vista.anterior = actual ? todas[i - 1] ?? null : todas.filter((s) => s.fecha < p.desde).at(-1) ?? null
    vista.siguiente = actual ? todas[i + 1] ?? null : todas.find((s) => s.fecha > p.desde) ?? null
    vista.actual = actual
    vista.sub = `${mayuscula(diaLargo(p.desde))}${n > 1 ? ` · ${n} sesiones` : ''}`
    if (actual) {
      const d = detalle(todas, actual)
      if (actual.bit) vista.sub += ` · Sesión #${actual.bit.numero}${actual.bit.enfoque ? ` · ${actual.bit.enfoque}` : ''}`
      Object.assign(vista, { cifras: d.cifras, detalle: d })
    }
    return vista
  }

  vista.marcas = marcas(todas, nat)
  Object.assign(vista, barras(todas, lista, p, hoy, nat))
  // Sin bitácora (endpoint caído) no hay métricas de natación que graficar
  if (nat && todas.some((s) => s.bit)) {
    const metrica = METRICAS.find((m) => m.clave === claveMetrica) ?? METRICAS[0]
    vista.evolucion = { metrica, puntos: linea(lista, metrica) }
  }
  return vista
}

/** El periodo con datos más reciente antes del que se mira (o el último que haya), para el enlace de «sin datos». */
export function ultimoConDatos(sesiones, p, sp = null) {
  const suyas = sp ? sesiones.filter((s) => s.sp === sp) : sesiones
  return suyas.filter((s) => s.fecha <= p.hasta).at(-1)?.fecha ?? suyas.at(-1)?.fecha ?? null
}


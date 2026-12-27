// Datos INVENTADOS para ver el panel sin nube. Deterministas: el mismo [hoy] da siempre lo mismo.
// Siguen el contrato de GET /api/ejercicio/sesiones y /diario.

import { diaSemana, diasEntre, lunes, sumarDias } from '../habitos/fechas.js'

const ORIGEN = 'com.huami.watch.hmwatchmanager'
const POR_PAGINA = 500
const DIAS = 370

// Generador pseudoaleatorio pequeño (mulberry32) con semilla
function azar(semilla) {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const entre = (r, a, b) => Math.round(a + r() * (b - a))
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z')
const desfase = (fecha) => (fecha.slice(5, 7) >= '04' && fecha.slice(5, 7) <= '10' ? 7200 : 3600)

// Tramos y descansos alternos hasta llenar la sesión
function tramos(r, inicioMs, duracionSeg) {
  const segmentos = []
  let t = 0
  let nado = true
  let activo = 0
  while (t < duracionSeg) {
    const seg = Math.min(nado ? entre(r, 90, 280) : entre(r, 20, 75), duracionSeg - t)
    const tipo = nado ? 62 : r() < 0.5 ? 39 : 44
    segmentos.push({ inicio: iso(inicioMs + t * 1000), fin: iso(inicioMs + (t + seg) * 1000), tipo, repeticiones: null })
    if (nado) activo += seg
    t += seg
    nado = !nado
  }
  return { segmentos, activo }
}

// [tipo, etiqueta, minutos mín, máx, metros por minuto (null: sin distancia), kcal por minuto, pulso]
const CLASES = {
  natacion: [74, null, 25, 45, 32, 7, 125],
  fuerza: [70, null, 35, 60, null, 5, 110],
  padel: [0, 'Pádel', 60, 90, null, 7, 135],
  spinning: [9, 'Spinning', 40, 55, 420, 9, 140],
  libre: [0, null, 20, 45, null, 6, 120],
  senderismo: [37, null, 90, 210, 62, 6, 115],
}

function sesion(r, fecha, nombre, hora) {
  let [tipo, etiqueta, minimo, maximo, ritmo, kcal, fc] = CLASES[nombre]
  // En verano, algún baño va en aguas abiertas
  if (nombre === 'natacion' && fecha.slice(5, 7) >= '06' && fecha.slice(5, 7) <= '09' && r() < 0.25) tipo = 73
  const duracionSeg = entre(r, minimo, maximo) * 60
  const d = desfase(fecha)
  const inicioMs = Date.parse(`${fecha}T${String(hora).padStart(2, '0')}:${String(entre(r, 0, 59)).padStart(2, '0')}:00Z`) - d * 1000
  const agua = tipo === 74 || tipo === 73 ? tramos(r, inicioMs, duracionSeg) : null
  const activoSeg = agua ? agua.activo : duracionSeg - entre(r, 0, 240)
  // De vez en cuando el reloj no registra la distancia o el pulso
  const sinDistancia = ritmo == null || r() < 0.06
  const sinPulso = r() < 0.05
  const kcalActivas = Math.round((duracionSeg / 60) * kcal * (0.85 + r() * 0.3))
  const fcMedia = sinPulso ? null : fc + entre(r, -10, 10)
  return {
    origen: ORIGEN,
    inicio: iso(inicioMs),
    fin: iso(inicioMs + duracionSeg * 1000),
    desfaseSeg: d,
    fecha,
    tipo,
    titulo: null,
    etiqueta,
    duracionSeg,
    activoSeg,
    distanciaM: sinDistancia ? null : Math.round(((agua ? activoSeg : duracionSeg) / 60) * ritmo / 25) * 25,
    kcalActivas,
    kcalTotales: kcalActivas + Math.round(duracionSeg / 60),
    fcMedia,
    fcMaxima: sinPulso ? null : fcMedia + entre(r, 18, 40),
    segmentos: agua ? agua.segmentos : [],
  }
}

export function datosDeEjemplo(hoy) {
  const r = azar(20260101)
  const sesiones = []
  const fcReposo = []
  const primero = sumarDias(hoy, -DIAS)
  let semana = ''
  let ritmoSemana = 0
  for (let i = 0; i <= DIAS; i++) {
    const fecha = sumarDias(primero, i)
    const hace = diasEntre(fecha, hoy)
    if (lunes(fecha) !== semana) {
      semana = lunes(fecha)
      const suerte = r()
      // Probabilidad de entrenar cada día: semanas vacías, flojas, normales y buenas
      ritmoSemana = suerte < 0.08 ? 0 : suerte < 0.25 ? 0.15 : suerte < 0.75 ? 0.42 : 0.72
    }
    // Una pausa larga hace unos cinco meses
    const pausa = hace >= 140 && hace <= 162
    // En las últimas semanas, natación a días fijos: que el ejemplo siempre tenga algo que enseñar
    if (hace <= 30 && hace % 5 === 1) sesiones.push(sesion(r, fecha, 'natacion', 8))
    if (!pausa && r() < ritmoSemana) {
      const dia = diaSemana(fecha)
      const nombre = dia >= 6 && r() < 0.45 ? 'senderismo'
        : ['natacion', 'natacion', 'natacion', 'fuerza', 'fuerza', 'padel', 'spinning', 'libre'][entre(r, 0, 7)]
      sesiones.push(sesion(r, fecha, nombre, dia >= 6 ? 9 : 19))
      if (r() < 0.05) sesiones.push(sesion(r, fecha, 'libre', 21))
    }
    // El pulso en reposo baja un poco a lo largo del año; algunos días faltan
    if (r() < 0.92) fcReposo.push({ fecha, bpm: Math.round(61 - (i / DIAS) * 5 + (pausa ? 3 : 0) + (r() * 4 - 2)) })
  }
  return { sesiones, fcReposo }
}

// Bitácora inventada: una fila por cada natación de los últimos 100 días y algunas solo suyas, anteriores
export function bitacoraDeEjemplo(hoy, sesiones = datosDeEjemplo(hoy).sesiones) {
  const r = azar(77)
  const enfoques = ['Técnica inventada', 'Series de ejemplo', 'Fondo suave (ejemplo)', 'Ritmo controlado de muestra']
  const fechas = sesiones.filter((s) => (s.tipo === 73 || s.tipo === 74) && diasEntre(s.fecha, hoy) <= 100).map((s) => s.fecha)
  return [...new Set(fechas)].map((fecha, i) => {
    const largos = entre(r, 8, 14) * 4
    const ciclosPorLargo = entre(r, 95, 130) / 10
    const tiempoSeg = entre(r, 1500, 2300)
    const pausadoSeg = entre(r, 60, 360)
    const fila = {
      numero: i + 1, fecha, enfoque: enfoques[i % enfoques.length], distanciaM: largos * 25, tiempoSeg,
      ritmoMedioSeg100m: entre(r, 130, 180), swolf: entre(r, 40, 50), largos: null, tiempoTotalSeg: null,
      pausadoSeg: null, nadoEfectivoSeg: null, descansoSeg: null, ciclos: null, ciclosPorLargo: null,
      movBrazoPorLargo: null, mPorCiclo: null, cadenciaMedia: null, cadenciaMax: null, pulsoMedio: null,
      pulsoMax: null, mejorRitmoSeg100m: null, teAerobico: null, kcal: entre(r, 180, 320), observaciones: null,
    }
    // Las primeras, solo con las cifras básicas
    if (i < 3) return fila
    return {
      ...fila, largos, ciclos: Math.round(largos * ciclosPorLargo), ciclosPorLargo, movBrazoPorLargo: ciclosPorLargo * 2,
      mPorCiclo: Math.round(2500 / ciclosPorLargo) / 100, cadenciaMedia: entre(r, 18, 24), cadenciaMax: entre(r, 30, 40),
      mejorRitmoSeg100m: entre(r, 90, 115), teAerobico: entre(r, 18, 32) / 10,
      tiempoTotalSeg: tiempoSeg + pausadoSeg, pausadoSeg,
    }
  })
}

/** Las mismas llamadas que la API, con su paginación. */
export function apiDeEjemplo(hoy) {
  const { sesiones } = datosDeEjemplo(hoy)
  const bitacora = bitacoraDeEjemplo(hoy, sesiones)
  const leer = (lista) => async ({ desde, hasta, pagina }) => {
    const dentro = lista.filter((x) => x.fecha >= desde && x.fecha <= hasta)
    return { sesiones: dentro.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA), hayMas: dentro.length > pagina * POR_PAGINA }
  }
  return { leerSesiones: leer(sesiones), leerNatacion: leer(bitacora) }
}

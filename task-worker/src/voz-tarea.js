// Tarea dictada en la PWA. Traducción de app/.../core/voice/VozTaskParser.kt. Se aparta de Android
// en esto: «ya» solo da prioridad alta como palabra suelta, el título conserva tildes y eñes, «a la…»
// solo sale del título si es una hora, «mañana por la mañana/tarde/noche» es mañana y una hora en letra
// se reconoce aunque vaya detrás de otro «a la…». El resto, rarezas
// incluidas, igual (ver docs/HABITOS_BACKLOG.md, sección 7). El texto dictado no va a los logs.

export const MAX_TEXTO = 300 // el mismo límite que ComandoTarea en Android
export const ZONA = 'Europe/Madrid'

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const MESES_REGEX = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre'
const NUMEROS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce',
  'quince', 'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidos', 'veintitres', 'veinticuatro',
  'veinticinco', 'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve', 'treinta', 'treinta y uno']
const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo']

// Las fechas y horas «de pared» (LocalDateTime) se manejan como si fueran UTC: sin saltos de horario.
const DIA_MS = 86400000
const crear = (anio, mes, dia) => {
  const d = new Date(Date.UTC(anio, mes - 1, dia))
  return d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia ? d : null
}
const sumarDias = (d, n) => new Date(d.getTime() + n * DIA_MS)
const iso = (d) => d.toISOString().slice(0, 10)
const dos = (n) => String(n).padStart(2, '0')

/** La hora de España del instante `ahora`, como fecha «de pared». */
export function horaLocal(ahora = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: ZONA, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(ahora).map((x) => [x.type, Number(x.value)]))
  return new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second))
}

const normalizar = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]+/g, '').replace(/\s+/g, ' ').trim()
const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1)

// Letra a letra, para que cada posición del texto sin tildes sea la misma del texto dictado.
const sinTilde = (c) => {
  const base = c.normalize('NFD').replace(/\p{Mn}/gu, '')
  return base.length === c.length ? base : c
}

function franjaDia(t) {
  const hay = (f) => t.includes(`esta ${f}`) || t.includes(`por la ${f}`) || t.includes(`de la ${f}`)
  return ['manana', 'tarde', 'noche'].find(hay) ?? null
}

function fechaHoraRelativa(t, ahora) {
  const m = t.match(/\ben\s+(\d+)\s+(minuto|minutos|hora|horas)\b/)
  if (!m) return null
  const d = new Date(ahora.getTime() + Number(m[1]) * (m[2].startsWith('minuto') ? 60000 : 3600000))
  return d.getUTCFullYear() <= 9999 ? d : null // una cifra disparatada no da fecha
}

const fechaFutura = (dia, mes, hoy) =>
  [0, 1].map((n) => crear(hoy.getUTCFullYear() + n, mes, dia)).find((f) => f && f >= hoy) ?? null

function fechaDiaMes(t, hoy) {
  const numerica = t.match(/\b(\d{1,2})[/-](\d{1,2})\b/)
  if (numerica) return fechaFutura(Number(numerica[1]), Number(numerica[2]), hoy)
  const m = t.match(new RegExp(`\\b(?:el\\s+)?(\\d{1,2}|[a-z]+(?:\\s+y\\s+[a-z]+)?)\\s+de\\s+(${MESES_REGEX})\\b`))
  if (!m) return null
  const palabra = m[1] === 'una' ? 1 : NUMEROS.indexOf(m[1])
  const dia = /^\d+$/.test(m[1]) ? Number(m[1]) : palabra > 0 ? palabra : null
  const mes = m[2] === 'setiembre' ? 9 : MESES.indexOf(m[2]) + 1
  return dia === null ? null : fechaFutura(dia, mes, hoy)
}

function soloDiaDelMes(t, hoy) {
  const m = t.match(/\bel\s+(\d{1,2})\b/)
  if (!m) return null
  return [0, 1].map((n) => {
    const base = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() + n, 1))
    return crear(base.getUTCFullYear(), base.getUTCMonth() + 1, Number(m[1]))
  }).find((f) => f && f >= hoy) ?? null
}

function diaSemana(t, ahora, hoy, hora) {
  const i = DIAS.findIndex((d) => t.includes(d))
  if (i < 0) return null
  const actual = (hoy.getUTCDay() + 6) % 7
  let fecha = sumarDias(hoy, (i - actual + 7) % 7)
  if (i === actual && hora && hora.h * 60 + hora.m < (ahora - hoy) / 60000) fecha = sumarDias(fecha, 7)
  return fecha
}

function fechaExplicita(t, ahora, hora) {
  const hoy = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate()))
  if (/\bpasado\s+manana\b/.test(t)) return sumarDias(hoy, 2)
  if (/\bmanana\s+por\s+la\s+(manana|tarde|noche)\b/.test(t)) return sumarDias(hoy, 1)
  if (/\besta\s+(manana|tarde|noche)\b/.test(t) || /\bpor\s+la\s+(manana|tarde|noche)\b/.test(t)) return hoy
  if (/\bmanana\b/.test(t)) return sumarDias(hoy, 1)
  if (/\bhoy\b/.test(t)) return hoy
  return fechaDiaMes(t, hoy) ?? soloDiaDelMes(t, hoy) ?? diaSemana(t, ahora, hoy, hora)
}

function segunFranja(h, franja) {
  if (franja === 'manana') return h === 12 ? 0 : h
  if (franja === 'noche' && h === 12) return 0
  if (franja && h >= 1 && h <= 11) return h + 12
  return h
}

/** La hora (0 a 23) que dice una palabra, o null si la palabra no es una hora. */
function horaEnLetra(palabra) {
  const extra = { una: 1, veintiuna: 21, medianoche: 0, mediodia: 12 }
  const h = Object.hasOwn(extra, palabra) ? extra[palabra] : NUMEROS.indexOf(palabra)
  return h >= 0 && h <= 23 ? h : null
}

function horaExplicita(t, franja) {
  const n = t.match(/\ba\s+las?\s+(\d{1,2})(?::(\d{2}))?(?:\s*horas?)?\b/)
  if (n) {
    const h = Number(n[1])
    const m = Number(n[2] ?? 0)
    if (h <= 23 && m <= 59) return { h: segunFranja(h, franja), m }
  }
  // El primer «a la…» cuya palabra sea una hora: «a la playa a las cinco» son las cinco
  const p = [...t.matchAll(HORA_LETRA)].find((m) => horaEnLetra(m[1]) !== null)
  if (!p) return null
  return { h: segunFranja(horaEnLetra(p[1]), franja), m: p[2] === 'media' ? 30 : p[2] === 'cuarto' ? 15 : 0 }
}

function prioridad(t) {
  if (['urgente', 'importante', 'prioritario', 'cuanto antes'].some((p) => t.includes(p)) || /\bya\b/.test(t)) return 'ALTA'
  if (t.includes('sin prisa') || t.includes('cuando puedas')) return 'BAJA'
  return 'MEDIA'
}

// El orden importa: es el de Android. Los dos de «a las…» solo borran si lo que sigue es una hora.
const HORA_CIFRA = /\ba\s+las?\s+(\d{1,2})(?::(\d{2}))?(?:\s*horas?)?\b/g
const HORA_LETRA = /\ba\s+las?\s+([a-z]+)(?:\s+y\s+(media|cuarto))?\b/g
const PATRONES_TITULO = [
  /\bpasado\s+manana\b/g,
  /\bmanana\s+por\s+la\s+(manana|tarde|noche)\b/g,
  /\bmanana\b/g,
  /\bhoy\b/g,
  /\besta\s+(manana|tarde|noche)\b/g,
  /\bpor\s+la\s+(manana|tarde|noche)\b/g,
  /\bde\s+la\s+(manana|tarde|noche)\b/g,
  /\b(?:el\s+)?\d{1,2}[/-]\d{1,2}\b/g,
  new RegExp(`\\b(?:el\\s+)?(\\d{1,2}|[a-z]+(?:\\s+y\\s+[a-z]+)?)\\s+de\\s+(${MESES_REGEX})\\b`, 'g'),
  /\bel\s+\d{1,2}\b/g,
  /\blunes\b|\bmartes\b|\bmiercoles\b|\bjueves\b|\bviernes\b|\bsabado\b|\bdomingo\b/g,
  /\ben\s+\d+\s+(minuto|minutos|hora|horas)\b/g,
  HORA_CIFRA,
  HORA_LETRA,
  /\burgente\b|\bimportante\b|\bprioritario\b|\bcuanto antes\b|\bya\b/g,
]

/**
 * Quita del texto dictado (en minúsculas) lo que ya está en otros campos. Se busca sin tildes y se
 * recorta el original. `hayHora`: si no se ha reconocido ninguna hora, «a las…» se queda.
 */
function limpiarTitulo(original, hayHora) {
  let texto = original.toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim()
  let plano = Array.from(texto.split(''), sinTilde).join('')
  for (const patron of PATRONES_TITULO) {
    for (const m of [...plano.matchAll(patron)].reverse()) {
      if (patron === HORA_CIFRA && !(hayHora && Number(m[1]) <= 23 && Number(m[2] ?? 0) <= 59)) continue
      if (patron === HORA_LETRA && !(hayHora && horaEnLetra(m[1]) !== null)) continue
      const fin = m.index + m[0].length
      plano = `${plano.slice(0, m.index)} ${plano.slice(fin)}`
      texto = `${texto.slice(0, m.index)} ${texto.slice(fin)}`
    }
  }
  return mayuscula(texto.replace(/\s+/g, ' ').trim())
}

/** `ahora` es la fecha «de pared» de horaLocal(). Devuelve los campos con los nombres de la API de tareas. */
export function interpretar(original, ahora = horaLocal()) {
  const t = normalizar(original)
  const franja = franjaDia(t)
  const relativa = fechaHoraRelativa(t, ahora)
  const explicita = horaExplicita(t, franja)
  const fecha = relativa ?? fechaExplicita(t, ahora, explicita)
  const porFranja = franja ? { manana: { h: 9, m: 0 }, tarde: { h: 17, m: 0 }, noche: { h: 21, m: 0 } }[franja] : null
  const hora = relativa ? { h: relativa.getUTCHours(), m: relativa.getUTCMinutes() } : explicita ?? porFranja
  const limpio = limpiarTitulo(original, explicita !== null)
  return {
    titulo: limpio || mayuscula(original.trim()),
    fecha_limite: fecha ? iso(fecha) : null,
    hora_limite: hora ? `${dos(hora.h)}:${dos(hora.m)}` : null,
    prioridad: prioridad(t),
  }
}

/** POST /api/tareas/voz { texto } → los campos para rellenar el formulario. No guarda nada. */
export async function handleVozTarea(request, env, { json, requireAuth }) {
  const { error } = await requireAuth(request, env)
  if (error) return error
  const bruto = await request.text()
  if (bruto.length > MAX_TEXTO * 8) return json({ error: 'Texto demasiado largo' }, 413)
  let texto
  try { texto = JSON.parse(bruto)?.texto } catch { texto = null }
  if (typeof texto !== 'string' || !texto.trim()) return json({ error: 'Falta el texto dictado' }, 400)
  if (texto.length > MAX_TEXTO) return json({ error: 'Texto demasiado largo' }, 413)
  const res = json({ data: interpretar(texto) })
  res.headers.set('Cache-Control', 'no-store')
  return res
}

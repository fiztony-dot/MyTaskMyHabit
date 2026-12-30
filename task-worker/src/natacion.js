// Pegar una sesión en la bitácora de natación (docs/EJERCICIO_HEALTH_CONNECT.md, 18.6).
// El texto se reconoce aquí; la PWA solo lo enseña. Son datos de salud: en los logs, solo recuentos y códigos.
// Solo se escriben las columnas de la plantilla: las demás (distancia, tiempo, pulso…) no se tocan.

export const MAX_TEXTO = 5000
const MAX_CUERPO = 32 * 1024
const MARGEN_FUTURO_MS = 48 * 60 * 60 * 1000

const SIN_DATO = new Set(['—', '–', '-'])
const TIPOS_NATACION = [73, 74]

const clave = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim()

// ── Valores ──────────────────────────────────────────────────────────────────

const coma = (v) => String(v).replace('.', ',')
const reloj = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} /100 m`

const entero = (max) => ({
  leer(t) {
    // «1.000» son mil
    const limpio = /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t
    const n = Number(limpio)
    return /^\d+$/.test(limpio) && n <= max ? n : undefined
  },
  ver: coma,
})
const numero = (max) => ({
  leer(t) {
    const n = Number(t.replace(',', '.'))
    return /^\d+([.,]\d+)?$/.test(t) && n <= max ? n : undefined
  },
  ver: coma,
})
const ritmo = {
  leer(t) {
    const m = /^(\d{1,2})\s*['’′:]\s*([0-5]\d)\s*(?:"|”|″|''|’’)?\s*(?:\/\s*100\s*m)?$/.exec(t)
    return m ? Number(m[1]) * 60 + Number(m[2]) : undefined
  },
  ver: reloj,
}
const libre = (max) => ({ leer: (t) => ([...t].length <= max ? t : undefined), ver: (v) => v })

// [nombres que se aceptan, columna, nombre en pantalla, tipo]
const CAMPOS = [
  [['vueltas'], 'largos', 'Vueltas (largos)', entero(5000)],
  [['ciclos', 'brazadas'], 'ciclos', 'Brazadas', entero(200000)],
  [['ciclos por largo', 'brazadas por largo'], 'ciclos_por_largo', 'Brazadas por largo', numero(1000)],
  [['movimientos de brazo por largo'], 'mov_brazo_por_largo', 'Movimientos de brazo por largo', numero(1000)],
  [['metros por ciclo', 'metros por brazada'], 'm_por_ciclo', 'Metros por brazada', numero(100)],
  [['swolf'], 'swolf', 'SWOLF', numero(1000)],
  [['cadencia media'], 'cadencia_media', 'Cadencia media', numero(300)],
  [['cadencia max', 'cadencia maxima'], 'cadencia_max', 'Cadencia máx.', numero(300)],
  [['ritmo medio'], 'ritmo_medio_seg_100m', 'Ritmo medio', ritmo],
  [['ritmo optimo'], 'mejor_ritmo_seg_100m', 'Ritmo óptimo', ritmo],
  [['te aerobico'], 'te_aerobico', 'TE aeróbico', numero(10)],
  [['enfoque'], 'enfoque', 'Enfoque', libre(500)],
  [['observaciones'], 'observaciones', 'Observaciones', libre(2000)],
]
const POR_CLAVE = new Map(CAMPOS.flatMap((c) => c[0].map((n) => [n, c])))

function fechaEs(t) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(20\d{2})$/.exec(t)
  if (!m) return null
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  const d = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : null
}

/**
 * Devuelve { numero, fecha, datos (columna → valor o null), noEntendidos, errores }. Un campo que no está
 * en el texto no aparece en [datos]; «—» aparece como null. Lo que sigue a «Observaciones» es parte de ella.
 */
export function reconocer(texto, ahora = Date.now()) {
  const datos = {}
  const noEntendidos = []
  const vistos = new Set()
  let numeroSesion = null
  let fecha = null
  let enObservaciones = false
  for (const linea of texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const m = /^([^:]{1,60}):\s*(.*)$/.exec(linea)
    const nombre = m ? clave(m[1]) : null
    const campo = POR_CLAVE.get(nombre)
    const conocido = campo || nombre === 'sesion' || nombre === 'fecha'
    if (enObservaciones && !conocido) {
      const junto = [datos.observaciones, linea].filter(Boolean).join('\n')
      if ([...junto].length <= 2000) datos.observaciones = junto
      else noEntendidos.push(linea)
      continue
    }
    enObservaciones = false
    const valor = m?.[2].trim()
    if (!conocido || !valor || vistos.has(campo?.[1] ?? nombre)) { noEntendidos.push(linea); continue }
    vistos.add(campo?.[1] ?? nombre)
    if (nombre === 'sesion') {
      const n = Number(valor.replace(/^#/, ''))
      if (/^#?\d+$/.test(valor) && n >= 1 && n <= 100000) numeroSesion = n
      else noEntendidos.push(linea)
    } else if (nombre === 'fecha') {
      fecha = fechaEs(valor)
      if (!fecha) noEntendidos.push(linea)
    } else {
      const [, columna, , tipo] = campo
      enObservaciones = columna === 'observaciones'
      const leido = SIN_DATO.has(valor) ? null : tipo.leer(valor)
      if (leido === undefined) noEntendidos.push(linea)
      else datos[columna] = leido
    }
  }
  const errores = []
  if (numeroSesion == null) errores.push('Falta «Sesión» con su número.')
  if (!fecha) errores.push('Falta «Fecha» como dd/mm/aaaa.')
  else if (Date.parse(`${fecha}T00:00:00Z`) > ahora + MARGEN_FUTURO_MS) errores.push('La fecha es futura.')
  if (Object.keys(datos).length === 0) errores.push('No se ha reconocido ningún dato.')
  return { numero: numeroSesion, fecha, datos, noEntendidos, errores }
}

// ── Vista previa y guardado ──────────────────────────────────────────────────

const esNatacion = (s) => {
  const etiqueta = s.etiqueta?.trim()
  return etiqueta ? etiqueta.toLowerCase() === 'natación' : TIPOS_NATACION.includes(s.tipo)
}
const dia = (iso) => iso.split('-').reverse().join('/')

/**
 * La natación del reloj con la que se unirá, con el mismo criterio que la PWA: por fecha y, si hay varias,
 * la n.ª de la bitácora con la n.ª del reloj.
 */
async function unionCon(env, usuarioId, r, previa, supabaseRequest) {
  const [reloj_, bitacora] = await Promise.all([
    supabaseRequest(env, 'GET', 'ejercicio_sesiones?select=inicio,desfase_seg,duracion_seg,activo_seg,distancia_m,tipo,etiqueta' +
      `&usuario_id=eq.${usuarioId}&eliminado_en=is.null&fecha=eq.${r.fecha}&order=inicio.asc,origen.asc`),
    supabaseRequest(env, 'GET',
      `ejercicio_natacion_bitacora?select=numero&usuario_id=eq.${usuarioId}&fecha=eq.${r.fecha}&order=numero.asc`),
  ])
  if (reloj_.error || bitacora.error) return { error: reloj_.error || bitacora.error }
  const nados = reloj_.data.filter(esNatacion)
  const orden = bitacora.data.filter((f) => f.numero < r.numero).length
  const s = nados[orden]
  const avisos = []
  const posteriores = bitacora.data.filter((f) => f.numero > r.numero).length
  if (posteriores && previa?.fecha !== r.fecha) {
    avisos.push('Ese día ya hay sesiones con un número mayor: cambiará con qué natación del reloj se une cada una.')
  }
  if (!s) avisos.push('No hay natación del reloj para esta sesión. Se guarda igual y se unirá cuando llegue.')
  else if (nados.length > 1) avisos.push(`Ese día hay ${nados.length} nataciones del reloj; se une con la ${orden + 1}.ª.`)
  return {
    avisos,
    sesion: s ? { inicio: s.inicio, desfaseSeg: s.desfase_seg, duracionSeg: s.duracion_seg, activoSeg: s.activo_seg, distanciaM: s.distancia_m } : null,
  }
}

export async function postNatacion(request, env, usuarioId, { json, supabaseRequest }) {
  const demasiado = () => json({ error: 'El texto es demasiado largo' }, 413)
  if (Number(request.headers.get('Content-Length')) > MAX_CUERPO) return demasiado()
  const crudo = await request.arrayBuffer()
  if (crudo.byteLength > MAX_CUERPO) return demasiado()
  let body
  try { body = JSON.parse(new TextDecoder().decode(crudo)) } catch { return json({ error: 'JSON no válido' }, 400) }
  const texto = body?.texto
  if (typeof texto !== 'string' || !texto.trim() || texto.includes('\u0000')) return json({ error: 'Falta el texto' }, 400)
  if ([...texto].length > MAX_TEXTO) return demasiado()
  const guardar = body.guardar === true

  const fallo = (error) => {
    console.error('[ejercicio] Error en la bitácora:', error.status)
    return json({ error: 'No se ha podido guardar ni consultar la bitácora' }, 503)
  }
  const r = reconocer(texto)
  if (guardar && r.errores.length) return json({ error: r.errores.join(' ') }, 400)

  let previa = null
  let union = { avisos: [], sesion: null }
  const filtro = `usuario_id=eq.${usuarioId}&numero=eq.${r.numero}`
  if (r.numero != null) {
    const { data, error } = await supabaseRequest(env, 'GET',
      `ejercicio_natacion_bitacora?select=fecha,${CAMPOS.map((c) => c[1]).join(',')}&${filtro}`)
    if (error) return fallo(error)
    previa = data[0] ?? null
    if (r.fecha) {
      union = await unionCon(env, usuarioId, r, previa, supabaseRequest)
      if (union.error) return fallo(union.error)
    }
  }
  const avisos = [...union.avisos]
  if (previa) {
    avisos.unshift(`La sesión ${r.numero} ya está guardada${r.fecha && previa.fecha !== r.fecha ? ` con fecha ${dia(previa.fecha)}` : ''}: se corregirá, sin duplicarse.`)
  }

  const ver = (tipo, v) => (v == null ? null : tipo.ver(v))
  const campos = CAMPOS.filter(([, columna]) => Object.hasOwn(r.datos, columna)).map(([, columna, nombre, tipo]) => {
    const valor = ver(tipo, r.datos[columna])
    const antes = previa ? ver(tipo, previa[columna]) : null
    return { nombre, valor, antes, cambia: previa != null && valor !== antes }
  })

  if (guardar) {
    const datos = { fecha: r.fecha, ...r.datos, actualizado_en: new Date().toISOString() }
    const { error } = previa
      ? await supabaseRequest(env, 'PATCH', `ejercicio_natacion_bitacora?${filtro}`, datos)
      : await supabaseRequest(env, 'POST', 'ejercicio_natacion_bitacora', { usuario_id: usuarioId, numero: r.numero, ...datos })
    if (error) return fallo(error)
    console.log('[ejercicio] Bitácora guardada, campos:', campos.length)
  }

  return json({
    guardado: guardar, existe: previa != null, numero: r.numero, fecha: r.fecha, campos,
    sesion: union.sesion, avisos, noEntendidos: r.noEntendidos, errores: r.errores,
  })
}

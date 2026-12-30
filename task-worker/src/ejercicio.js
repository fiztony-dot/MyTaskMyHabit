// Endpoints de Ejercicio (ver docs/EJERCICIO_HEALTH_CONNECT.md, «Contrato de la API»).
// Son datos de salud: el usuario sale siempre del JWT, las respuestas no se cachean
// y en los logs solo van códigos de estado.

import { postNatacion } from './natacion.js'

export const MAX_OPS = 500
export const MAX_BYTES = 512 * 1024
export const MAX_SEGMENTOS = 1000
export const MAX_ETIQUETA = 40
const MAX_ANIOS = 5
const POR_PAGINA = 500
// Un reloj muy adelantado dejaría la fila bloqueada frente a los cambios posteriores
const MARGEN_FUTURO_MS = 48 * 60 * 60 * 1000

// ── Validadores ──────────────────────────────────────────────────────────────

const objeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const entero = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max
const decimal = (max) => (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max
const texto = (max) => (v) => typeof v === 'string' && [...v].length <= max && !v.includes('\u0000')
const origen = (v) => typeof v === 'string' && /^[A-Za-z0-9._-]{1,200}$/.test(v)

function fecha(v) {
  if (typeof v !== 'string' || !/^(20\d{2}|2100)-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v)
}

const instante = (v) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/.test(v) &&
  !Number.isNaN(Date.parse(v)) && fecha(v.slice(0, 10))

// Se guarda con precisión de milisegundos, la de la clave de Android
const normalizar = (v) => new Date(v).toISOString()

// ── Forma de cada fila ───────────────────────────────────────────────────────

// [nombre en la API, columna, validador, admite null]
const SEGMENTO = ['inicio', 'fin', 'tipo', 'repeticiones']
const duracion = entero(0, 7 * 86400)
const pulso = entero(1, 300)

function segmentos(lista) {
  if (lista === null) return []
  if (!Array.isArray(lista) || lista.length > MAX_SEGMENTOS) return undefined
  const salida = []
  for (const s of lista) {
    if (!objeto(s) || Object.keys(s).some((k) => !SEGMENTO.includes(k))) return undefined
    const { inicio, fin, tipo, repeticiones } = s
    if (!instante(inicio) || !instante(fin) || Date.parse(fin) < Date.parse(inicio)) return undefined
    if (!entero(0, 1000)(tipo)) return undefined
    if (repeticiones !== null && !entero(0, 100000)(repeticiones)) return undefined
    salida.push({ inicio: normalizar(inicio), fin: normalizar(fin), tipo, repeticiones })
  }
  return salida
}

const TIPOS = {
  sesion: [
    ['origen', 'origen', origen],
    ['inicio', 'inicio', instante],
    ['fin', 'fin', instante],
    ['desfaseSeg', 'desfase_seg', entero(-64800, 64800)],
    ['fecha', 'fecha', fecha],
    ['tipo', 'tipo', entero(0, 1000)],
    ['titulo', 'titulo', texto(500), true],
    ['etiqueta', 'etiqueta', texto(MAX_ETIQUETA), true],
    ['duracionSeg', 'duracion_seg', duracion],
    ['activoSeg', 'activo_seg', duracion],
    ['distanciaM', 'distancia_m', decimal(1e7), true],
    ['kcalActivas', 'kcal_activas', decimal(1e6), true],
    ['kcalTotales', 'kcal_totales', decimal(1e6), true],
    ['fcMedia', 'fc_media', pulso, true],
    ['fcMaxima', 'fc_maxima', pulso, true],
    ['segmentos', 'segmentos', (v) => Array.isArray(v), true],
  ],
  pasos: [
    ['fecha', 'fecha', fecha],
    ['pasos', 'pasos', entero(0, 1e6), true],
    ['distanciaM', 'distancia_m', decimal(1e7), true],
    ['objetivo', 'objetivo', entero(0, 1e6), true],
  ],
  fcReposo: [
    ['fecha', 'fecha', fecha],
    ['bpm', 'bpm', pulso],
  ],
}

// Devuelve { op } lista para la base de datos o { codigo } de rechazo
export function validarOp(entrada, ahora = Date.now()) {
  if (!objeto(entrada)) return { codigo: 'op_no_valida' }
  const { tipo, clienteEn, eliminada = false, datos, ...resto } = entrada
  if (Object.keys(resto).length || typeof eliminada !== 'boolean' || !objeto(datos)) return { codigo: 'op_no_valida' }
  const campos = Object.hasOwn(TIPOS, tipo) ? TIPOS[tipo] : null
  if (!campos) return { codigo: 'tipo_no_valido' }
  if (!instante(clienteEn)) return { codigo: 'cliente_en_no_valido' }
  if (Date.parse(clienteEn) > ahora + MARGEN_FUTURO_MS) return { codigo: 'cliente_en_futuro' }
  if (Object.keys(datos).some((k) => !campos.some(([nombre]) => nombre === k))) return { codigo: 'campo_no_admitido' }

  const fila = {}
  for (const [nombre, columna, validador, nulable] of campos) {
    // La fila va completa: omitir un campo no es lo mismo que mandarlo a null
    if (!Object.hasOwn(datos, nombre)) return { codigo: 'falta_campo' }
    let valor = datos[nombre]
    if (nombre === 'segmentos') valor = segmentos(valor)
    if (valor === null && nulable) { fila[columna] = null; continue }
    if (valor === undefined || !validador(valor)) return { codigo: 'campo_no_valido' }
    fila[columna] = valor
  }

  if (tipo === 'sesion') {
    if (Date.parse(fila.fin) < Date.parse(fila.inicio)) return { codigo: 'campo_no_valido' }
    fila.inicio = normalizar(fila.inicio)
    fila.fin = normalizar(fila.fin)
    fila.titulo = fila.titulo?.trim() ? fila.titulo : null
    fila.etiqueta = fila.etiqueta?.trim() ? fila.etiqueta : null
  }
  return { op: { tipo, cliente_en: normalizar(clienteEn), eliminada, datos: fila } }
}

// ── Escritura ────────────────────────────────────────────────────────────────

async function postCambios(request, env, usuarioId, { json, supabaseRequest }) {
  const demasiado = () => json({ error: `Lote demasiado grande: máximo ${MAX_OPS} operaciones y ${MAX_BYTES / 1024} KB` }, 413)
  if (Number(request.headers.get('Content-Length')) > MAX_BYTES) return demasiado()
  const crudo = await request.arrayBuffer()
  if (crudo.byteLength > MAX_BYTES) return demasiado()

  let body
  try { body = JSON.parse(new TextDecoder().decode(crudo)) } catch { return json({ error: 'JSON no válido' }, 400) }
  const ops = body?.ops
  if (!Array.isArray(ops) || ops.length === 0) return json({ error: 'El campo ops debe ser una lista no vacía' }, 400)
  if (ops.length > MAX_OPS) return demasiado()

  const validas = []
  const rechazadas = []
  ops.forEach((entrada, i) => {
    const { op, codigo } = validarOp(entrada)
    if (op) validas.push({ i, ...op })
    else rechazadas.push({ indice: i, codigo })
  })

  let aplicadas = 0
  let ignoradas = 0
  if (validas.length) {
    const { data, error } = await supabaseRequest(env, 'POST', 'rpc/ejercicio_aplicar_cambios',
      { p_usuario_id: usuarioId, p_ops: validas })
    if (error) {
      console.error('[ejercicio] Error aplicando lote:', error.status)
      return json({ error: 'No se pudieron guardar los cambios' }, 503)
    }
    ({ aplicadas, ignoradas } = data)
    for (const r of data.rechazadas) rechazadas.push({ indice: r.i, codigo: r.codigo })
  }
  rechazadas.sort((a, b) => a.indice - b.indice)
  return json({ aplicadas, ignoradas, rechazadas })
}

// ── Lectura ──────────────────────────────────────────────────────────────────

function parametros(url) {
  const desde = url.searchParams.get('desde')
  const hasta = url.searchParams.get('hasta')
  const pagina = Number(url.searchParams.get('pagina') ?? 1)
  if (!fecha(desde) || !fecha(hasta)) return { error: 'desde y hasta son obligatorios (AAAA-MM-DD)' }
  if (desde > hasta) return { error: 'desde no puede ser posterior a hasta' }
  // Comparación de texto: vale también si desde es un 29 de febrero
  if (hasta > `${Number(desde.slice(0, 4)) + MAX_ANIOS}${desde.slice(4)}`) {
    return { error: `El rango máximo es de ${MAX_ANIOS} años` }
  }
  if (!Number.isInteger(pagina) || pagina < 1 || pagina > 100000) return { error: 'pagina no válida' }
  return { desde, hasta, pagina }
}

// Lee una página. Pide una fila de más para saber si hay otra.
async function leerPagina(env, tabla, tipo, orden, usuarioId, { desde, hasta, pagina }, supabaseRequest) {
  const columnas = TIPOS[tipo].map(([, columna]) => columna).join(',')
  const { data, error } = await supabaseRequest(env, 'GET',
    `${tabla}?select=${columnas}&usuario_id=eq.${usuarioId}&eliminado_en=is.null` +
    `&fecha=gte.${desde}&fecha=lte.${hasta}&order=${orden}` +
    `&limit=${POR_PAGINA + 1}&offset=${(pagina - 1) * POR_PAGINA}`)
  if (error) return { error }
  return { filas: data.slice(0, POR_PAGINA), hayMas: data.length > POR_PAGINA }
}

const sinMilisegundosVacios = (v) => new Date(v).toISOString().replace('.000Z', 'Z')

// De columnas a nombres de la API; lo ausente sale como null
function salida(tipo, fila) {
  const r = {}
  for (const [nombre, columna] of TIPOS[tipo]) r[nombre] = fila[columna] ?? null
  if (tipo === 'sesion') {
    r.inicio = sinMilisegundosVacios(r.inicio)
    r.fin = sinMilisegundosVacios(r.fin)
    r.segmentos = (r.segmentos ?? []).map((s) => (
      { ...s, inicio: sinMilisegundosVacios(s.inicio), fin: sinMilisegundosVacios(s.fin) }))
  }
  return r
}

function falloDeLectura(error, json) {
  console.error('[ejercicio] Error leyendo:', error.status)
  return json({ error: 'No se pudieron leer los datos' }, 503)
}

async function getSesiones(url, env, usuarioId, { json, supabaseRequest }) {
  const p = parametros(url)
  if (p.error) return json({ error: p.error }, 400)
  const r = await leerPagina(env, 'ejercicio_sesiones', 'sesion', 'inicio.asc,origen.asc', usuarioId, p, supabaseRequest)
  if (r.error) return falloDeLectura(r.error, json)
  return json({ sesiones: r.filas.map((f) => salida('sesion', f)), hayMas: r.hayMas })
}

async function getDiario(url, env, usuarioId, { json, supabaseRequest }) {
  const p = parametros(url)
  if (p.error) return json({ error: p.error }, 400)
  const [pasos, reposo] = await Promise.all([
    leerPagina(env, 'ejercicio_pasos_diarios', 'pasos', 'fecha.asc', usuarioId, p, supabaseRequest),
    leerPagina(env, 'ejercicio_fc_reposo', 'fcReposo', 'fecha.asc', usuarioId, p, supabaseRequest),
  ])
  if (pasos.error || reposo.error) return falloDeLectura(pasos.error || reposo.error, json)
  return json({
    pasos: pasos.filas.map((f) => salida('pasos', f)),
    fcReposo: reposo.filas.map((f) => salida('fcReposo', f)),
    hayMas: pasos.hayMas || reposo.hayMas,
  })
}

// ── Bitácora de natación ──────────────────────────────────────

// [nombre en la API, columna]. Las sesiones nuevas entran pegando su texto (natacion.js).
export const BITACORA = [
  ['numero', 'numero'],
  ['fecha', 'fecha'],
  ['enfoque', 'enfoque'],
  ['distanciaM', 'distancia_m'],
  ['tiempoSeg', 'tiempo_seg'],
  ['ritmoMedioSeg100m', 'ritmo_medio_seg_100m'],
  ['swolf', 'swolf'],
  ['largos', 'largos'],
  ['tiempoTotalSeg', 'tiempo_total_seg'],
  ['pausadoSeg', 'pausado_seg'],
  ['nadoEfectivoSeg', 'nado_efectivo_seg'],
  ['descansoSeg', 'descanso_seg'],
  ['ciclos', 'ciclos'],
  ['ciclosPorLargo', 'ciclos_por_largo'],
  ['movBrazoPorLargo', 'mov_brazo_por_largo'],
  ['mPorCiclo', 'm_por_ciclo'],
  ['cadenciaMedia', 'cadencia_media'],
  ['cadenciaMax', 'cadencia_max'],
  ['pulsoMedio', 'pulso_medio'],
  ['pulsoMax', 'pulso_max'],
  ['mejorRitmoSeg100m', 'mejor_ritmo_seg_100m'],
  ['teAerobico', 'te_aerobico'],
  ['kcal', 'kcal'],
  ['observaciones', 'observaciones'],
]

async function getNatacion(url, env, usuarioId, { json, supabaseRequest }) {
  const p = parametros(url)
  if (p.error) return json({ error: p.error }, 400)
  const { data, error } = await supabaseRequest(env, 'GET',
    `ejercicio_natacion_bitacora?select=${BITACORA.map(([, columna]) => columna).join(',')}` +
    `&usuario_id=eq.${usuarioId}&fecha=gte.${p.desde}&fecha=lte.${p.hasta}&order=fecha.asc,numero.asc` +
    `&limit=${POR_PAGINA + 1}&offset=${(p.pagina - 1) * POR_PAGINA}`)
  if (error) return falloDeLectura(error, json)
  const sesiones = data.slice(0, POR_PAGINA).map((fila) =>
    Object.fromEntries(BITACORA.map(([nombre, columna]) => [nombre, fila[columna] ?? null])))
  return json({ sesiones, hayMas: data.length > POR_PAGINA })
}

// ── Rutas ────────────────────────────────────────────────────────────────────

const RUTAS = {
  '/api/ejercicio/sesiones': 'GET',
  '/api/ejercicio/diario': 'GET',
  '/api/ejercicio/cambios': 'POST',
  '/api/ejercicio/natacion': 'GET, POST',
}

async function atender(request, env, helpers) {
  const { json, requireAuth, resolveUser } = helpers
  const url = new URL(request.url)
  const permitido = Object.hasOwn(RUTAS, url.pathname) ? RUTAS[url.pathname] : null
  if (!permitido) return json({ error: 'Ruta no encontrada' }, 404)
  if (!permitido.split(', ').includes(request.method)) {
    const res = json({ error: 'Método no permitido' }, 405)
    res.headers.set('Allow', permitido)
    return res
  }

  const auth = await requireAuth(request, env)
  if (auth.error) return auth.error
  const usuarioId = await resolveUser(auth.user.sub, env)
  if (usuarioId === null) return json({ error: 'Usuario no encontrado en la base de datos' }, 404)

  if (url.pathname === '/api/ejercicio/sesiones') return getSesiones(url, env, usuarioId, helpers)
  if (url.pathname === '/api/ejercicio/diario') return getDiario(url, env, usuarioId, helpers)
  if (url.pathname === '/api/ejercicio/natacion') {
    return request.method === 'GET' ? getNatacion(url, env, usuarioId, helpers) : postNatacion(request, env, usuarioId, helpers)
  }
  return postCambios(request, env, usuarioId, helpers)
}

export async function handleEjercicio(request, env, helpers) {
  let res
  try {
    res = await atender(request, env, helpers)
  } catch (err) {
    // Solo el tipo de error: el mensaje podría contener datos
    console.error('[ejercicio] Error interno:', err?.name)
    res = helpers.json({ error: 'Error interno' }, 500)
  }
  res.headers.set('Cache-Control', 'no-store')
  return res
}

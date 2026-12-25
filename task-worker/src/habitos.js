// Endpoints de Hábitos (ver docs/HABITOS_MIGRACION.md, sección 3).
// El usuario sale siempre del JWT. No se registra nunca contenido de hábitos.

export const MAX_OPS = 500
export const MAX_BYTES = 512 * 1024
const POR_PAGINA = 500

// ── Validadores ──────────────────────────────────────────────────────────────

const INT32 = 2147483647
const entero = (v) => Number.isInteger(v) && Math.abs(v) <= INT32
const id = (v) => Number.isSafeInteger(v) && v >= 0
const real = (v) => typeof v === 'number' && Number.isFinite(v)
const booleano = (v) => typeof v === 'boolean'
const texto = (max) => (v) => typeof v === 'string' && v.length <= max && !v.includes('\u0000')
const enumerado = (...valores) => (v) => valores.includes(v)

function fecha(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v)
}

const hora = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,9})?)?$/.test(v)

const instante = (v) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(v) &&
  !Number.isNaN(Date.parse(v)) && fecha(v.slice(0, 10))

const tramos = (v) => Array.isArray(v) && v.length <= 50 && v.every((t) =>
  t && real(t.desde) && (t.hasta === null || real(t.hasta)) && entero(t.porcentaje))

// Un '?' delante marca el campo como opcional (admite null o ausencia)
const opc = (validador) => ({ validador, opcional: true })

const frecuencia = enumerado('DIARIA', 'SEMANAL', 'MENSUAL')
const tipoObjetivo = enumerado('FRECUENCIA', 'CUANTITATIVO', 'LIMITE_MAXIMO')
const tipoMedicion = enumerado('BINARIO', 'PROPORCIONAL_CON_TOPE', 'PROPORCIONAL_SIN_TOPE')

const definicion = {
  frecuencia, tipo_objetivo: tipoObjetivo, veces_por_dia: entero,
  objetivo_valor: opc(entero), unidad: opc(texto(50)),
  es_compuesto_por_tareas: booleano, minimo_tareas_cumplimiento: opc(entero),
  objetivo_porcentaje_dias: opc(entero), puede_superar_100: booleano,
  dias_semana: opc((v) => typeof v === 'string' && /^([1-7](,[1-7]){0,6})?$/.test(v)),
  tipo_medicion: tipoMedicion, limite_maximo: opc(real), tramos_limite: opc(tramos),
}

// Orden = orden de aplicación (padres antes que hijos)
export const TABLAS = {
  habitos_categorias: {
    clave: ['id'],
    campos: { id, nombre: texto(200), icono: texto(50), color: texto(20), orden: entero },
  },
  habitos: {
    clave: ['id'],
    campos: {
      id, nombre: texto(200), descripcion: opc(texto(5000)), categoria_id: id, fecha_inicio: fecha,
      ...definicion,
      criterio_cumplimiento_tareas: enumerado('TODAS', 'PARCIAL'),
      objetivo_racha_semanas: entero, recordatorios_activos: booleano, hora_recordatorio: opc(hora),
      alerta_activada: booleano, hora_alerta: opc(hora), icono: texto(50), color_hex: texto(20),
      activo: booleano, fecha_modificacion: opc(fecha), pausado: booleano,
      fecha_inicio_pausa: opc(fecha), fecha_fin_pausa: opc(fecha),
      dificultad: (v) => entero(v) && v >= 1 && v <= 5,
      ube_activo: booleano, orden: entero, archivado: booleano,
    },
  },
  habitos_tareas: {
    clave: ['id'],
    campos: { id, habito_id: id, nombre: texto(500), descripcion: opc(texto(5000)), completada: booleano },
  },
  habitos_versiones: {
    clave: ['habito_id', 'fecha_inicio'],
    campos: { habito_id: id, fecha_inicio: fecha, ...definicion, id_local: id },
  },
  habitos_pausas: {
    clave: ['id'],
    campos: { id, habito_id: id, fecha_inicio: fecha, fecha_fin: opc(fecha) },
  },
  habitos_registros: {
    clave: ['habito_id', 'fecha'],
    campos: { habito_id: id, fecha, valor_progreso: entero, completado: booleano, valor_decimal: real, id_local: id },
  },
  habitos_tareas_registros: {
    clave: ['tarea_id', 'fecha'],
    campos: { tarea_id: id, fecha, habito_id: id, completada: booleano, id_local: id },
  },
}

const ORDEN = Object.keys(TABLAS)

// Devuelve { op } normalizada o { motivo } de rechazo
export function validarOp(op) {
  if (!op || typeof op !== 'object') return { motivo: 'La operación no es un objeto' }
  const def = Object.hasOwn(TABLAS, op.tabla) ? TABLAS[op.tabla] : null
  if (!def) return { motivo: 'Tabla no admitida' }
  if (op.accion !== 'upsert' && op.accion !== 'delete') return { motivo: 'Acción no válida. Valores: upsert, delete' }
  if (!instante(op.cliente_en)) return { motivo: 'cliente_en debe ser una fecha ISO 8601 con zona' }
  const entrada = op.datos
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return { motivo: 'Faltan los datos' }

  const sobra = Object.keys(entrada).find((k) => !Object.hasOwn(def.campos, k))
  if (sobra !== undefined) return { motivo: `Campo no admitido: ${sobra.slice(0, 40)}` }

  const nombres = op.accion === 'delete' ? def.clave : Object.keys(def.campos)
  const datos = {}
  for (const nombre of nombres) {
    const regla = def.campos[nombre]
    const validador = typeof regla === 'function' ? regla : regla.validador
    let valor = entrada[nombre]
    // Room guarda los tramos como texto JSON
    if (nombre === 'tramos_limite' && typeof valor === 'string') {
      try { valor = JSON.parse(valor) } catch { return { motivo: 'Campo no válido: tramos_limite' } }
    }
    if (valor === undefined || valor === null) {
      if (regla.opcional) { datos[nombre] = null; continue }
      return { motivo: `Falta el campo ${nombre}` }
    }
    if (!validador(valor)) return { motivo: `Campo no válido: ${nombre}` }
    datos[nombre] = valor
  }
  return { op: { tabla: op.tabla, accion: op.accion, cliente_en: op.cliente_en, datos } }
}

const MOTIVOS_BD = {
  23503: 'Hace referencia a un hábito que no existe',
  23514: 'Valor fuera de rango',
  23502: 'Falta un campo obligatorio',
}

// ── Handlers ─────────────────────────────────────────────────────────────────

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
    const { op, motivo } = validarOp(entrada)
    if (op) validas.push({ i, ...op })
    else rechazadas.push({ indice: i, motivo })
  })

  let aplicadas = 0
  if (validas.length) {
    // sort es estable: dentro de una tabla se respeta el orden de envío
    validas.sort((a, b) => ORDEN.indexOf(a.tabla) - ORDEN.indexOf(b.tabla))
    const { data, error } = await supabaseRequest(env, 'POST', 'rpc/habitos_aplicar_cambios',
      { p_usuario_id: usuarioId, p_ops: validas })
    if (error) {
      console.error('[habitos] Error aplicando lote:', error.status)
      return json({ error: 'No se pudieron guardar los cambios' }, 503)
    }
    aplicadas = data.aplicadas
    for (const r of data.rechazadas) {
      rechazadas.push({ indice: r.i, motivo: MOTIVOS_BD[r.codigo] || 'No se pudo guardar' })
    }
  }
  rechazadas.sort((a, b) => a.indice - b.indice)
  return json({ data: { aplicadas, rechazadas } })
}

function consulta(tabla, usuarioId, orden, limite, desplazamiento, extra = '') {
  const columnas = Object.keys(TABLAS[tabla].campos).join(',')
  return `${tabla}?select=${columnas}&usuario_id=eq.${usuarioId}&eliminado_en=is.null${extra}` +
    `&order=${orden}&limit=${limite}&offset=${desplazamiento}`
}

// Supabase corta cada respuesta (1000 filas por defecto): se pide hasta que no quede nada
async function leerTodo(env, tabla, usuarioId, supabaseRequest) {
  const filas = []
  const orden = TABLAS[tabla].clave.join(',')
  for (;;) {
    const { data, error } = await supabaseRequest(env, 'GET', consulta(tabla, usuarioId, orden, 1000, filas.length))
    if (error) return { error }
    if (data.length === 0) return { filas }
    filas.push(...data)
  }
}

async function getDefiniciones(env, usuarioId, { json, supabaseRequest }) {
  const partes = {
    categorias: 'habitos_categorias', habitos: 'habitos', tareas: 'habitos_tareas',
    versiones: 'habitos_versiones', pausas: 'habitos_pausas',
  }
  const data = {}
  for (const [nombre, tabla] of Object.entries(partes)) {
    const { filas, error } = await leerTodo(env, tabla, usuarioId, supabaseRequest)
    if (error) {
      console.error('[habitos] Error leyendo definiciones:', error.status)
      return json({ error: 'No se pudieron leer los hábitos' }, 503)
    }
    data[nombre] = filas
  }
  return json({ data })
}

async function getRegistros(url, env, usuarioId, { json, supabaseRequest }) {
  const desde = url.searchParams.get('desde')
  const hasta = url.searchParams.get('hasta')
  const tipo = url.searchParams.get('tipo') || 'registros'
  const pagina = Number(url.searchParams.get('pagina') || 1)
  if (!fecha(desde) || !fecha(hasta)) return json({ error: 'desde y hasta son obligatorios (AAAA-MM-DD)' }, 400)
  if (desde > hasta) return json({ error: 'desde no puede ser posterior a hasta' }, 400)
  if (tipo !== 'registros' && tipo !== 'tareas') return json({ error: 'tipo no válido. Valores: registros, tareas' }, 400)
  if (!Number.isInteger(pagina) || pagina < 1 || pagina > 100000) return json({ error: 'pagina no válida' }, 400)

  const tabla = tipo === 'tareas' ? 'habitos_tareas_registros' : 'habitos_registros'
  const orden = tipo === 'tareas' ? 'fecha,tarea_id' : 'fecha,habito_id'
  // Se pide una fila de más para saber si hay otra página
  const { data, error } = await supabaseRequest(env, 'GET', consulta(
    tabla, usuarioId, orden, POR_PAGINA + 1, (pagina - 1) * POR_PAGINA, `&fecha=gte.${desde}&fecha=lte.${hasta}`))
  if (error) {
    console.error('[habitos] Error leyendo registros:', error.status)
    return json({ error: 'No se pudieron leer los registros' }, 503)
  }
  return json({ data: data.slice(0, POR_PAGINA), pagina, hayMas: data.length > POR_PAGINA })
}

// ── Rutas ────────────────────────────────────────────────────────────────────

const RUTAS = {
  '/api/habitos/definiciones': 'GET',
  '/api/habitos/registros': 'GET',
  '/api/habitos/cambios': 'POST',
}

export async function handleHabitos(request, env, helpers) {
  const { json, requireAuth, resolveUser } = helpers
  const url = new URL(request.url)
  const permitido = Object.hasOwn(RUTAS, url.pathname) ? RUTAS[url.pathname] : null
  if (!permitido) return json({ error: 'Ruta no encontrada' }, 404)
  if (request.method !== permitido) {
    const res = json({ error: 'Método no permitido' }, 405)
    res.headers.set('Allow', permitido)
    return res
  }

  const auth = await requireAuth(request, env)
  if (auth.error) return auth.error
  const usuarioId = await resolveUser(auth.user.sub, env)
  if (usuarioId === null) return json({ error: 'Usuario no encontrado en la base de datos' }, 404)

  if (url.pathname === '/api/habitos/definiciones') return getDefiniciones(env, usuarioId, helpers)
  if (url.pathname === '/api/habitos/registros') return getRegistros(url, env, usuarioId, helpers)
  return postCambios(request, env, usuarioId, helpers)
}

// MyFood dentro de la PWA. Los datos siguen en el Worker de MyFood: aquí se comprueba la sesión y que el
// usuario es el dueño, y se le piden por el service binding MYFOOD. No se guardan ni se cachean.

export const PREFIJO = '/api/myfood/'
export const ESPERA_MS = 60_000
const MAX_CUERPO = 4096

/** Solo el dueño. Sin MYFOOD_USUARIO_ID configurado no pasa nadie. */
export const esDueno = (env, usuarioId) =>
  usuarioId !== null && usuarioId !== undefined && String(env.MYFOOD_USUARIO_ID ?? '') === String(usuarioId)

// ruta de la PWA → métodos admitidos
const RUTAS = [
  [/^datos$/, ['GET']],
  [/^informes$/, ['GET', 'POST']],
  [/^informes\/previa$/, ['POST']],
  [/^informes\/\d{1,9}$/, ['GET', 'DELETE']],
  [/^correcciones$/, ['GET', 'POST']],
  [/^correcciones\/\d{1,9}$/, ['DELETE']],
  [/^correcciones\/\d{1,9}\/deshacer$/, ['POST']],
]

const sinCache = (cuerpo, status, tipo = 'application/json; charset=utf-8') =>
  new Response(cuerpo, { status, headers: { 'Content-Type': tipo, 'Cache-Control': 'private, no-store' } })
const error = (mensaje, status) => sinCache(JSON.stringify({ error: mensaje }), status)

export async function handleMyFood(request, env, { requireAuth, resolveUser }, esperaMs = ESPERA_MS) {
  const auth = await requireAuth(request, env)
  if (auth.error) {
    const r = new Response(auth.error.body, auth.error)
    r.headers.set('Cache-Control', 'no-store')
    return r
  }
  if (!esDueno(env, await resolveUser(auth.user.sub, env))) return error('Sin acceso', 403)

  const ruta = new URL(request.url).pathname.slice(PREFIJO.length)
  const regla = RUTAS.find(([patron]) => patron.test(ruta))
  if (!regla) return error('Ruta no encontrada', 404)
  if (!regla[1].includes(request.method)) return error('Método no permitido', 405)

  let cuerpo
  if (request.method === 'POST') {
    cuerpo = await request.text()
    if (cuerpo.length > MAX_CUERPO) return error('Petición demasiado grande', 413)
  }

  try {
    if (!env.MYFOOD) throw new Error('sin binding')
    let reloj
    const limite = new Promise((_, no) => { reloj = setTimeout(() => no(new Error('tiempo')), esperaMs) })
    const r = await Promise.race([
      env.MYFOOD.fetch(new Request(`https://myfood/${ruta}`, { method: request.method, body: cuerpo })),
      limite,
    ]).finally(() => clearTimeout(reloj))
    if (r.status >= 500) throw new Error(`estado ${r.status}`)
    return sinCache(r.body, r.status, r.headers.get('Content-Type') ?? undefined)
  } catch (e) {
    console.error('[myfood] No responde:', e.message)
    return error('MyFood no responde', 502)
  }
}

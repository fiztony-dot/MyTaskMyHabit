import axios from 'axios'

const BASE_URL = import.meta.env.VITE_BACKEND_URL || 'https://api.myafiappdomain.com'

// AuthContext registra aquí su función logout para que el interceptor la llame en 401
let onUnauthorized = null
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn
}

// El Worker responde 503 «sesion_no_comprobada» cuando no puede comprobar la sesión: no se cierra,
// se avisa (AvisoSesion) y se deja reintentar.
let sinComprobar = false
const oyentes = new Set()
export function avisarSesion(valor) {
  if (valor === sinComprobar) return
  sinComprobar = valor
  oyentes.forEach((f) => f())
}
export const sesionSinComprobar = {
  suscribir: (f) => { oyentes.add(f); return () => oyentes.delete(f) },
  leer: () => sinComprobar,
}

const client = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
})

client.interceptors.request.use((config) => {
  const token = localStorage.getItem('mtmh_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

client.interceptors.response.use(
  (response) => { avisarSesion(false); return response },
  (error) => {
    if (error.response?.status === 503 && error.response.data?.codigo === 'sesion_no_comprobada') avisarSesion(true)
    // error.response es undefined en errores de red/timeout — no interpretar como 401
    // /auth/login y /auth/realtime-token no deben disparar logout en 401:
    // el primero porque el 401 es "credenciales incorrectas", no sesión caducada;
    // el segundo porque Realtime es secundario y su fallo no debe expulsar al usuario.
    const isAuthEndpoint =
      error.config?.url?.includes('/auth/login') ||
      error.config?.url?.includes('/auth/realtime-token')
    if (error.response?.status === 401 && !isAuthEndpoint) {
      if (onUnauthorized) {
        onUnauthorized()
      } else {
        // Fallback si el contexto aún no está montado
        localStorage.removeItem('mtmh_token')
        localStorage.removeItem('mtmh_user')
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

export default client

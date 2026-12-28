import client from './client'

/** El último envío del móvil (null si no hay ninguno). */
export const getDatos = () => client.get('/api/myfood/datos', { timeout: 60000 }).then((r) => r.data)

/** Qué decir cuando falla: solo afecta a esta sección. */
export function mensajeDe(error) {
  if (error.response?.status === 403) return 'Esta sección es privada: tu usuario no tiene acceso.'
  return error.response?.data?.error && error.response.status < 500
    ? error.response.data.error
    : 'MyFood no responde. El resto de la app funciona con normalidad; vuelve a intentarlo en un momento.'
}

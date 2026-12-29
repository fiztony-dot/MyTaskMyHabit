import client from './client'

const de = (promesa) => promesa.then((r) => r.data)
const espera = { timeout: 70000 }

/** El último envío del móvil (null si no hay ninguno). */
export const getDatos = () => de(client.get('/api/myfood/datos', espera))

export const getInformes = () => de(client.get('/api/myfood/informes', espera))
export const getInforme = (id) => de(client.get(`/api/myfood/informes/${id}`, espera))
export const getPrevia = (peticion) => de(client.post('/api/myfood/informes/previa', peticion, espera))
export const pedirInforme = (peticion) => de(client.post('/api/myfood/informes', peticion, espera))
export const borrarInforme = (id) => de(client.delete(`/api/myfood/informes/${id}`, espera))

/** Qué decir cuando falla: solo afecta a esta sección. */
export function mensajeDe(error) {
  if (error.response?.status === 403) return 'Esta sección es privada: tu usuario no tiene acceso.'
  return error.response?.data?.error && error.response.status < 500
    ? error.response.data.error
    : 'MyFood no responde. El resto de la app funciona con normalidad; vuelve a intentarlo en un momento.'
}

export const getCorrecciones = () => de(client.get('/api/myfood/correcciones', espera))
export const corregir = (correccion) => de(client.post('/api/myfood/correcciones', correccion, espera))
export const cancelarCorreccion = (id) => de(client.delete(`/api/myfood/correcciones/${id}`, espera))
export const deshacerCorreccion = (id) => de(client.post(`/api/myfood/correcciones/${id}/deshacer`, {}, espera))

import client from './client'

// Lo único que la PWA escribe es la bitácora de natación, pegando su texto. Las etiquetas se editan en Android.
export const leerSesiones = (params) => client.get('/api/ejercicio/sesiones', { params }).then((r) => r.data)

export const leerNatacion = (params) => client.get('/api/ejercicio/natacion', { params }).then((r) => r.data)

/** Sin [guardar], solo la vista previa. */
export const pegarNatacion = (texto, guardar) =>
  client.post('/api/ejercicio/natacion', { texto, guardar }).then((r) => r.data)

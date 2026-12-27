import client from './client'

// Solo lectura: la PWA no escribe nada de ejercicio. Las etiquetas se editan en Android.
export const leerSesiones = (params) => client.get('/api/ejercicio/sesiones', { params }).then((r) => r.data)

export const leerNatacion = (params) => client.get('/api/ejercicio/natacion', { params }).then((r) => r.data)

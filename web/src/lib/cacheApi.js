// Qué respuestas de la API puede guardar el service worker. Las de ejercicio son datos de salud: nunca.
export const API = 'https://api.myafiappdomain.com'

export const seGuarda = (url) => url.origin === API && !url.pathname.startsWith('/api/ejercicio')

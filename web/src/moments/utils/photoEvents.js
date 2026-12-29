// Emisor de eventos ligero para sincronizar pantallas sin recargar — equivalente web de
// PhotoEvents.kt (SharedFlow) en la app Android. Cuando una foto se desvincula de una
// persona desde el visor, la galería de esa persona escucha este evento y la quita de su
// lista al instante, sin depender de que React Router vuelva a montar el componente ni de
// recargar desde el servidor (navigate(-1) con React Router no remonta ni vuelve a
// disparar el useEffect de carga si el componente nunca se desmontó).
const listeners = new Set()

export function notifyRemovedFromPerson(photoId, personId) {
  for (const listener of listeners) {
    listener({ photoId, personId })
  }
}

export function onRemovedFromPerson(callback) {
  listeners.add(callback)
  return () => listeners.delete(callback)
}

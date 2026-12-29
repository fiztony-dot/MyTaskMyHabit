// La API de OurMoments, tal como la usa su web (sin las notificaciones, que siguen allí)
const API_BASE = import.meta.env?.VITE_OURMOMENTS_URL || 'https://ourmoments-r2.onrender.com'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

async function request(path, { method = 'GET', token, body } = {}) {
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    })
  } catch {
    throw new ApiError('Error de conexión. Comprueba tu internet e inténtalo de nuevo.', 0)
  }

  if (response.status === 401) {
    throw new ApiError('SESSION_EXPIRED', 401)
  }

  const text = await response.text()
  const data = text ? JSON.parse(text) : null

  if (!response.ok) {
    throw new ApiError(data?.error || `Error ${response.status}`, response.status)
  }

  return data
}

// Inicio guarda las favoritas en memoria: al marcar o desmarcar una hay que volver a pedirlas
const alCambiarFavoritas = []
export const avisarDeFavoritas = (fn) => alCambiarFavoritas.push(fn)
const cambiandoFavoritas = (peticion) => peticion.finally(() => alCambiarFavoritas.forEach((fn) => fn()))

export const api = {
  login: (username, password) =>
    request('/auth/login', { method: 'POST', body: { username, password } }),

  activateCollection: (token, collectionId) =>
    request(`/collections/${collectionId}/activate`, { method: 'POST', token }),

  years: (token) => request('/library/years', { token }),

  photos: (token, { year, limit = 60, offset = 0 } = {}) => {
    const params = new URLSearchParams()
    if (year != null) params.set('year', String(year))
    params.set('limit', String(limit))
    params.set('offset', String(offset))
    return request(`/library?${params.toString()}`, { token })
  },

  // Iteración W2
  albums: (token) => request('/albums', { token }),

  albumPhotos: (token, albumId) => request(`/albums/${encodeURIComponent(albumId)}/photos`, { token }),

  highlights: (token) => request('/highlights', { token }),

  search: (token, query, limit = 48) => {
    const params = new URLSearchParams({ q: query, limit: String(limit) })
    return request(`/library/search?${params.toString()}`, { token })
  },

  // Iteración W3
  locations: (token) => request('/library/locations', { token }),

  placesOverrides: (token) => request('/library/places/overrides', { token }),

  memories: (token) => request('/library/memories', { token }),

  markHighlight: (token, photoId, albumId) =>
    cambiandoFavoritas(request('/highlights', { method: 'POST', token, body: { photoId, albumId } })),

  unmarkHighlight: (token, photoId) =>
    cambiandoFavoritas(request(`/highlights/${encodeURIComponent(photoId)}`, { method: 'DELETE', token })),

  // Iteración W5 — reconocimiento facial (AWS Rekognition), mismos endpoints que Android
  // (Iteración 19). Dormido sin credenciales AWS en el backend: /people simplemente
  // devuelve una lista vacía.
  people: (token) => request('/people', { token }),

  personPhotos: (token, personId) => request(`/people/${personId}/photos`, { token }),

  // Corrección: photoIds son las fotos que el usuario revisó y confirmó que sí son esa
  // persona (ver PersonGroupReviewPage) — el resto del grupo se desvincula en el backend.
  confirmPerson: (token, personId, name, photoIds) =>
    request(`/people/${personId}`, { method: 'PATCH', token, body: { name, photoIds } }),

  dismissPerson: (token, personId) =>
    request(`/people/${personId}`, { method: 'PATCH', token, body: { dismissed: true } }),

  // Corrección: caras sin persona asignada (excluidas al confirmar un grupo a medias, o
  // liberadas al descartar uno entero) — visibles aparte para reasignarlas a mano o
  // descartarlas definitivamente.
  orphanFaces: (token) => request('/people/orphans', { token }),

  assignOrphanFace: (token, faceId, personId) =>
    request(`/people/orphans/${faceId}`, { method: 'PATCH', token, body: { personId } }),

  discardOrphanFace: (token, faceId) =>
    request(`/people/orphans/${faceId}`, { method: 'PATCH', token, body: { discard: true } }),

  // Iteración W6: portada manual de un grupo de persona — mismo endpoint que ya usa Android
  // (ver backend routes/people.js PUT /:personId/cover).
  setPersonCover: (token, personId, photoId) =>
    request(`/people/${personId}/cover`, { method: 'PUT', token, body: { photoId } }),

  // Personas: lista ligera para selectores de asignación/reasignación
  peopleList: (token) => request('/people/list', { token }),

  // Personas: caras de una foto concreta (para reasignación)
  facesForPhoto: (token, photoId) =>
    request(`/people/faces/by-photo?photoId=${encodeURIComponent(photoId)}`, { token }),

  // Personas: reasignar una cara a otra persona o dejarla huérfana
  reassignFace: (token, faceId, personId) =>
    request(`/people/faces/${faceId}/reassign`, { method: 'PATCH', token, body: { personId } }),

  // Personas: asignar manualmente una foto a una persona (existente o nueva)
  assignPhotoToPerson: (token, photoId, personId, newPersonName) =>
    request('/people/assign', { method: 'POST', token, body: { photoId, personId, newPersonName } }),

  // Mejora: "Fotos sin identificar" — fotos sin ninguna cara asociada en absoluto (ni por
  // Rekognition ni manual), distinto de orphanFaces (esas sí tienen una cara detectada, solo
  // que sin persona). unassignedPhotosCount es un recuento ligero para el indicador de
  // Personas, sin traer todas las fotos completas.
  unassignedPhotos: (token) => request('/people/unassigned-photos', { token }),
  unassignedPhotosCount: (token) => request('/people/unassigned-photos/count', { token }),

  // Mejora: marcar fotos de "Fotos sin identificar" como "sin personas" — el usuario indica
  // explícitamente que no hay nadie que identificar. Excluye las fotos tanto de esta lista
  // como del backfill de Rekognition (no vuelven a reaparecer, ver backend routes/people.js).
  markNoPeople: (token, photoIds) =>
    request('/people/mark-no-people', { method: 'POST', token, body: { photoIds } })
}

export { API_BASE }

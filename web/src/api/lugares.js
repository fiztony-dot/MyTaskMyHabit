import client from './client'

export const getLugares  = ()         => client.get('/api/lugares').then(r => r.data.data)
export const postLugar   = (body)     => client.post('/api/lugares', body).then(r => r.data.data)
export const putLugar    = (id, body) => client.put(`/api/lugares/${id}`, body).then(r => r.data.data)
export const deleteLugar = (id)       => client.delete(`/api/lugares/${id}`).then(r => r.data)
export const buscarLugar = (q)        => client.get('/api/lugares/buscar', { params: { q } }).then(r => r.data.data)

export function traducirError(e) {
  const status = e.response?.status
  const detalle = e.response?.data?.error || ''
  if (status === 400) return `Revisa los datos del formulario${detalle ? ': ' + detalle : ''}`
  if (status === 401) return 'Tu sesión ha caducado'
  if (status === 404) return 'No se ha encontrado el lugar'
  if (status === 405) return 'Operación no permitida'
  if (status === 409) return 'Ese lugar ya está en tu lista'
  if (status === 429) return 'Demasiadas peticiones, espera un momento'
  if (status >= 500)  return 'Error del servidor, inténtalo de nuevo'
  return e.message || 'Error inesperado'
}

import client from './client'

export const getLugares  = ()         => client.get('/api/lugares').then(r => r.data.data)
export const postLugar   = (body)     => client.post('/api/lugares', body).then(r => r.data.data)
export const putLugar    = (id, body) => client.put(`/api/lugares/${id}`, body).then(r => r.data.data)
export const deleteLugar = (id)       => client.delete(`/api/lugares/${id}`).then(r => r.data)
export const buscarLugar = (q)        => client.get('/api/lugares/buscar', { params: { q } }).then(r => r.data.data)

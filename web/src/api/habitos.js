import client from './client'

// Solo lectura: el panel no escribe nada
export const leerDefiniciones = () => client.get('/api/habitos/definiciones').then((r) => r.data.data)

export const leerRegistros = (params) => client.get('/api/habitos/registros', { params }).then((r) => r.data)

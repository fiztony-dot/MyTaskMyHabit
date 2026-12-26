// Direcciones del panel: la pestaña, el hábito y el rango viajan en la dirección.

export const RANGOS = [['30d', '30 días'], ['90d', '90 días'], ['12m', '12 meses'], ['todo', 'Todo']]
export const RANGO_INICIAL = '12m'

export const leerRango = (params) => {
  const rango = params.get('rango')
  return RANGOS.some(([clave]) => clave === rango) ? rango : RANGO_INICIAL
}

/** El rango inicial y la pestaña «Hoy» no se escriben. */
export function urlPanel({ pestana = 'hoy', habito = null, rango = RANGO_INICIAL } = {}) {
  const q = new URLSearchParams({
    ...(pestana === 'hoy' ? {} : { pestana }),
    ...(habito == null || habito === '' ? {} : { habito: String(habito) }),
    ...(rango === RANGO_INICIAL ? {} : { rango }),
  }).toString()
  return q ? `/habitos?${q}` : '/habitos'
}

export const urlHabito = (id, rango) => urlPanel({ pestana: 'habito', habito: id, rango })

/** El hábito que pide la dirección o, si no está, el primero; [noExiste] para avisarlo. */
export function habitoDeDireccion(id, habitos, primero) {
  const pedido = id == null ? null : habitos.find((d) => String(d.habito.id) === id)
  return { elegido: pedido ?? primero, noExiste: id != null && !pedido && habitos.length > 0 }
}

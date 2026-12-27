// Direcciones del panel: la pestaña, el hábito y el rango viajan en la dirección.

export const RANGOS = [['30d', '30 días'], ['90d', '90 días'], ['12m', '12 meses'], ['todo', 'Todo']]
export const RANGO_INICIAL = '12m'

export const leerRango = (params) => {
  const rango = params.get('rango')
  return RANGOS.some(([clave]) => clave === rango) ? rango : RANGO_INICIAL
}

export const PESTANAS = [['resumen', 'Resumen'], ['habitos', 'Hábitos'], ['habito', 'Por hábito']]

/** Las direcciones antiguas («hoy», «estadisticas») llevan a Resumen. */
export const leerPestana = (params) => PESTANAS.find(([clave]) => clave === params.get('pestana'))?.[0] ?? 'resumen'

/** El rango inicial y la pestaña «Resumen» no se escriben. */
export function urlPanel({ pestana = 'resumen', habito = null, rango = RANGO_INICIAL, categoria = null } = {}) {
  const q = new URLSearchParams({
    ...(pestana === 'resumen' ? {} : { pestana }),
    ...(habito == null || habito === '' ? {} : { habito: String(habito) }),
    ...(categoria == null || categoria === '' ? {} : { categoria: String(categoria) }),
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

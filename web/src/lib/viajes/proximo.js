// El próximo viaje o, si no hay ninguno, lo último que se añadió
const esFuturo = (l, hoy) => (l.fecha_visita ? l.fecha_visita.slice(0, 10) > hoy : l.anio != null && l.anio > Number(hoy.slice(0, 4)))
// Con solo el año no se sabe cuándo: cuenta como el final de ese año
const orden = (l) => l.fecha_visita?.slice(0, 10) ?? `${l.anio}-12-31`
const antiguedad = (l) => `${l.created_at ?? ''}|${String(l.id ?? '').padStart(12, '0')}`

/** La fecha con el detalle que hay. «Mes y año» se guarda como día 1, así que un día 1 se lee como el mes. */
export function cuandoEs(l) {
  if (!l.fecha_visita) return l.anio ? String(l.anio) : ''
  const [a, m, d] = l.fecha_visita.slice(0, 10).split('-').map(Number)
  return new Date(a, m - 1, d).toLocaleDateString('es-ES', d === 1 ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long', year: 'numeric' })
}

export function proximoOUltimo(lugares, hoy = new Date().toLocaleDateString('sv-SE')) {
  const futuros = lugares.filter((l) => esFuturo(l, hoy)).sort((a, b) => orden(a).localeCompare(orden(b)))
  if (futuros.length) return { proximo: true, lugar: futuros[0] }
  const ciudades = lugares.filter((l) => (l.tipo ?? 'ciudad') === 'ciudad')
  const ultimo = [...(ciudades.length ? ciudades : lugares)].sort((a, b) => antiguedad(b).localeCompare(antiguedad(a)))[0]
  return ultimo ? { proximo: false, lugar: ultimo } : null
}

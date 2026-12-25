// Descarga paginada de registros. [pedir] hace la petición y devuelve { data, hayMas }.

export async function descargarTodo(pedir, desde, hasta, tipo) {
  const filas = []
  for (let pagina = 1; ; pagina++) {
    const respuesta = await pedir({ desde, hasta, tipo, pagina })
    filas.push(...respuesta.data)
    if (!respuesta.hayMas) return filas
  }
}

/**
 * Amplía lo cargado hacia atrás pidiendo solo lo que falta.
 * [cargado]: { desde, registros, tareas } o null.
 */
export async function ampliar(pedir, cargado, desde, hoy, diaAnterior) {
  if (cargado && cargado.desde <= desde) return cargado
  const hasta = cargado ? diaAnterior(cargado.desde) : hoy
  const [registros, tareas] = await Promise.all(
    ['registros', 'tareas'].map((tipo) => descargarTodo(pedir, desde, hasta, tipo)))
  return {
    desde,
    registros: registros.concat(cargado?.registros ?? []),
    tareas: tareas.concat(cargado?.tareas ?? []),
  }
}

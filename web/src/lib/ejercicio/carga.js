// Descarga paginada de los dos endpoints. [pedir] hace una petición y devuelve el cuerpo de la respuesta.

async function paginas(pedir, params, campos) {
  const filas = Object.fromEntries(campos.map((c) => [c, []]))
  for (let pagina = 1; ; pagina++) {
    const respuesta = await pedir({ ...params, pagina })
    // Una respuesta que no cumple el contrato (p. ej. el HTML de la web) no es «cero datos»
    if (!campos.every((c) => Array.isArray(respuesta?.[c]))) throw new Error('Respuesta no válida')
    for (const c of campos) filas[c].push(...respuesta[c])
    if (!respuesta.hayMas) return filas
  }
}

/** El API admite como mucho 5 años por petición: el intervalo, partido en trozos que caben. */
export function tramos(desde, hasta) {
  const lista = []
  for (let anio = Number(desde.slice(0, 4)); anio <= Number(hasta.slice(0, 4)); anio += 5) {
    const a = `${anio}-01-01`
    const b = `${anio + 4}-12-31`
    lista.push({ desde: a > desde ? a : desde, hasta: b < hasta ? b : hasta })
  }
  return lista
}

/** Todo lo que hay entre [desde] y [hasta]. Los pasos vienen en el diario, pero aún no se usan. */
export async function descargar({ leerSesiones, leerDiario }, desde, hasta) {
  const partes = await Promise.all(tramos(desde, hasta).map((t) => Promise.all([
    paginas(leerSesiones, t, ['sesiones']),
    paginas(leerDiario, t, ['pasos', 'fcReposo']),
  ])))
  return {
    sesiones: partes.flatMap(([a]) => a.sesiones),
    fcReposo: partes.flatMap(([, b]) => b.fcReposo),
  }
}

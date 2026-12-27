// Descarga paginada. [pedir] hace una petición y devuelve el cuerpo de la respuesta.

async function paginas(pedir, params) {
  const filas = []
  for (let pagina = 1; ; pagina++) {
    const respuesta = await pedir({ ...params, pagina })
    // Una respuesta que no cumple el contrato (p. ej. el HTML de la web) no es «cero datos»
    if (!Array.isArray(respuesta?.sesiones)) throw new Error('Respuesta no válida')
    filas.push(...respuesta.sesiones)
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

const todo = async (pedir, desde, hasta) => (await Promise.all(tramos(desde, hasta).map((t) => paginas(pedir, t)))).flat()

/** Sesiones y bitácora. Si la bitácora falla, se sigue sin ella; si fallan las sesiones, es un error. */
export async function descargar({ leerSesiones, leerNatacion }, desde, hasta) {
  const [sesiones, bitacora] = await Promise.all([
    todo(leerSesiones, desde, hasta),
    todo(leerNatacion, desde, hasta).catch(() => []),
  ])
  return { sesiones, bitacora }
}

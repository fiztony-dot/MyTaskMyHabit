// Las fotos al azar de Inicio, de todas las colecciones. Los permisos de cada colección quedan solo en memoria
import { api } from './api'
import { guardarSesion, leerSesion } from './sesion'
import { elegir } from '../lib/carrusel'

const POR_COLECCION = 24
const permisos = new Map()

export const tokenDe = (coleccion) => permisos.get(coleccion)

/** null si no hay sesión de OurMoments (o ha caducado: se olvida y se vuelve a pedir al entrar). */
export async function pedirFotos() {
  const sesion = leerSesion()
  permisos.clear()
  if (!sesion?.token) return null
  const activa = sesion.activeCollectionId
  try {
    let colecciones = sesion.collections ?? []
    try { colecciones = await api.collections(sesion.token) } catch (e) { if (e.status === 401) throw e }
    if (!colecciones.length) colecciones = [{ id: activa }]

    const cada = await Promise.allSettled(colecciones.map(async ({ id }) => {
      // Activar una colección solo da otro token: no cambia nada en el servidor
      const token = id === activa ? sesion.token : (await api.activateCollection(sesion.token, id)).token
      permisos.set(id, token)
      return (await api.random(token, POR_COLECCION)).map((f) => ({ ...f, coleccion: id }))
    }))

    const caducada = cada.find((r) => r.reason?.status === 401)
    if (caducada) throw caducada.reason
    // Una colección que falla no impide ver las demás
    const bien = cada.filter((r) => r.status === 'fulfilled')
    if (!bien.length) throw cada[0].reason
    return elegir(bien.flatMap((r) => r.value))
  } catch (error) {
    if (error.status !== 401) throw error
    guardarSesion(null)
    return null
  }
}

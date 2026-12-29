// Las favoritas de la colección elegida en MyMoments, para el carrusel de Inicio. Se guardan solo en memoria:
// al volver a Inicio no se repiten las llamadas
import { api, avisarDeFavoritas } from './api'
import { guardarSesion, leerSesion } from './sesion'
import { claveDe, elegir } from '../lib/carrusel'

const VIDEO = /\.(mp4|mov|avi|mkv|webm)($|\?|_)|\/video\//i

let guardado = null // { clave, coleccion, favoritas }
let ultima = null // la foto que se estaba viendo
const albumes = new Map()

export function olvidar() {
  guardado = null
  ultima = null
  albumes.clear()
}
avisarDeFavoritas(olvidar)

export const viendo = (foto) => { ultima = claveDe(foto) }

const claveSesion = (s) => `${s.user?.username}/${s.activeCollectionId}`
const nombreColeccion = (s) => s.collections?.find((c) => c.id === s.activeCollectionId)?.name ?? 'esta colección'

/** La favorita, con la versión de 1080 px (el servidor la guarda junto a la miniatura). */
export function aFoto(h, coleccion) {
  const mini = h.thumbnailUrl || h.url
  return {
    id: h.photoId, coleccion, albumId: h.albumId, url: h.url, thumbnailUrl: mini,
    slideshowUrl: mini.replace(/_thumb(?=$|\?)/, '_slide'),
    filename: h.photoId.split('/').pop(), isHighlight: true,
    resourceType: VIDEO.test(h.photoId) || VIDEO.test(h.url ?? '') ? 'video' : 'image',
  }
}

/** Doce al azar entre todas. Al volver, se empieza por la que se estaba viendo, que ya está descargada. */
function seleccion({ favoritas, coleccion }) {
  const elegidas = elegir(favoritas)
  const vista = favoritas.find((f) => claveDe(f) === ultima)
  return { coleccion, fotos: vista ? [vista, ...elegidas.filter((f) => f !== vista)].slice(0, elegidas.length) : elegidas }
}

/** Lo que se puede pintar ya, sin pedir nada; undefined si hay que pedirlo. */
export function fotosGuardadas() {
  const sesion = leerSesion()
  if (!sesion?.token || guardado?.clave !== claveSesion(sesion)) return undefined
  return seleccion(guardado)
}

const caducada = (error) => {
  if (error.status !== 401) throw error
  guardarSesion(null)
  olvidar()
  return null
}

/** null si no hay sesión de OurMoments (o ha caducado: se olvida y se vuelve a pedir al entrar). */
export async function pedirFotos() {
  const sesion = leerSesion()
  if (!sesion?.token) { olvidar(); return null }
  const clave = claveSesion(sesion)
  if (guardado?.clave !== clave) {
    olvidar()
    try {
      // Una sola llamada: el token ya es el de la colección elegida
      const favoritas = (await api.highlights(sesion.token))
        .map((h) => aFoto(h, sesion.activeCollectionId))
        .filter((f) => f.resourceType !== 'video')
      guardado = { clave, coleccion: nombreColeccion(sesion), favoritas }
    } catch (error) {
      return caducada(error)
    }
  }
  return seleccion(guardado)
}

/** Fecha y lugar (las favoritas no los traen): se leen del álbum de la foto, una vez por álbum. */
export async function datosDe(foto) {
  const sesion = leerSesion()
  if (!foto.albumId || !sesion?.token) return null
  if (!albumes.has(foto.albumId)) {
    albumes.set(foto.albumId, api.albumPhotos(sesion.token, foto.albumId)
      .then((l) => new Map(l.map((f) => [f.id, f])))
      // Sin estos datos la foto se ve igual
      .catch(() => new Map()))
  }
  const f = (await albumes.get(foto.albumId)).get(foto.id)
  return f ? { date: f.date, placeName: f.placeName, country: f.country, resourceType: f.resourceType } : null
}

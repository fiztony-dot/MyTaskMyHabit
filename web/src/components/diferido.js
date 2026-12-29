import { lazy } from 'react'

/**
 * Como React.lazy, marcando el fallo de descarga (sin red, o una versión nueva que ya no tiene
 * ese fichero). Reintentarlo dentro de la página no sirve: hay que recargar.
 */
export const diferido = (importar) => lazy(() => importar().catch((error) => {
  throw Object.assign(new Error('No se ha podido descargar', { cause: error }), { descarga: true })
}))

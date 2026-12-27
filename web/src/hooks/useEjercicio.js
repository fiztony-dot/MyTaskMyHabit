import { useCallback, useEffect, useState } from 'react'
import { leerNatacion, leerSesiones } from '../api/ejercicio'
import { descargar } from '../lib/ejercicio/carga'
import { unir } from '../lib/ejercicio/sesiones'
import { apiDeEjemplo } from '../lib/ejercicio/ejemplo'
import { hoyLocal } from '../lib/habitos/fechas'

// Se pide todo (en tramos): hace falta el primer dato para no contar como inactivo lo anterior.
// Health Connect no existía antes de esta fecha
const DESDE_SIEMPRE = '2015-01-01'

/** Los datos solo viven en la memoria de la pantalla: ni almacenamiento ni consola. */
export function useEjercicio(ejemplo) {
  const [estado, setEstado] = useState(null)
  const [intento, setIntento] = useState(0)
  const [hoy, setHoy] = useState(() => hoyLocal())

  useEffect(() => {
    const revisar = () => setHoy(hoyLocal())
    document.addEventListener('visibilitychange', revisar)
    return () => document.removeEventListener('visibilitychange', revisar)
  }, [])

  const clave = `${ejemplo}·${intento}·${hoy}`
  useEffect(() => {
    let vigente = true
    const api = ejemplo ? apiDeEjemplo(hoy) : { leerSesiones, leerNatacion }
    descargar(api, DESDE_SIEMPRE, hoy)
      .then(({ sesiones, bitacora }) => vigente && setEstado({ clave, datos: unir(sesiones, bitacora), fallo: false }))
      .catch(() => vigente && setEstado({ clave, datos: unir([]), fallo: true }))
    return () => { vigente = false }
  }, [clave, ejemplo, hoy])

  const actualizar = useCallback(() => setIntento((n) => n + 1), [])
  const listo = estado?.clave === clave

  return {
    datos: listo ? estado.datos : null,
    fallo: listo && estado.fallo,
    cargando: !listo,
    hoy,
    actualizar,
  }
}

import { useCallback, useEffect, useState } from 'react'
import { leerDiario, leerSesiones } from '../api/ejercicio'
import { descargar } from '../lib/ejercicio/carga'
import { ordenarSesiones, primeraFecha } from '../lib/ejercicio/calculo'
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
    const api = ejemplo ? apiDeEjemplo(hoy) : { leerSesiones, leerDiario }
    descargar(api, DESDE_SIEMPRE, hoy)
      .then(({ sesiones, fcReposo }) => vigente && setEstado({
        clave, sesiones: ordenarSesiones(sesiones), fcReposo, primera: primeraFecha(sesiones, fcReposo), fallo: false,
      }))
      .catch(() => vigente && setEstado({ clave, sesiones: [], fcReposo: [], primera: null, fallo: true }))
    return () => { vigente = false }
  }, [clave, ejemplo, hoy])

  const actualizar = useCallback(() => setIntento((n) => n + 1), [])
  const listo = estado?.clave === clave

  return {
    sesiones: listo ? estado.sesiones : [],
    fcReposo: listo ? estado.fcReposo : [],
    primera: listo ? estado.primera : null,
    fallo: listo && estado.fallo,
    cargando: !listo,
    hoy,
    actualizar,
  }
}

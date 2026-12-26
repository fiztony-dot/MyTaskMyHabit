import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { leerDefiniciones, leerRegistros } from '../api/habitos'
import { ampliar } from '../lib/habitos/carga'
import { analizar, inicioDescarga, inicioRango } from '../lib/habitos/calculo'
import { hoyLocal, minF, sumarDias } from '../lib/habitos/fechas'

function mensaje(error) {
  if (!error.response) return 'Sin conexión. Comprueba la red y vuelve a intentarlo.'
  if (error.response.status === 401) return 'La sesión ha caducado. Vuelve a iniciar sesión.'
  return 'No se pudieron leer los hábitos. Inténtalo más tarde.'
}

/** [minimoDias]: histórico que hace falta aunque el rango elegido sea más corto. */
export function useHabitos(claveRango, minimoDias = 0) {
  const [definiciones, setDefiniciones] = useState(null)
  const [cargado, setCargado] = useState(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const [hoy, setHoy] = useState(() => hoyLocal())
  // Las descargas van en serie para no pedir dos veces el mismo tramo
  const cola = useRef(Promise.resolve())
  const acumulado = useRef(null)

  useEffect(() => {
    const revisar = () => setHoy(hoyLocal())
    document.addEventListener('visibilitychange', revisar)
    return () => document.removeEventListener('visibilitychange', revisar)
  }, [])

  useEffect(() => {
    let vigente = true
    setError('')
    leerDefiniciones()
      .then((d) => vigente && setDefiniciones(d))
      .catch((e) => vigente && setError(mensaje(e)))
    return () => { vigente = false }
  }, [intento])

  const desde = useMemo(
    () => (definiciones ? inicioRango(claveRango, hoy, definiciones.habitos.filter((h) => !h.archivado)) : null),
    [definiciones, claveRango, hoy])

  const desdeDatos = desde && inicioDescarga(minF(desde, sumarDias(hoy, -minimoDias)))

  useEffect(() => {
    if (!desdeDatos) return
    let vigente = true
    setError('')
    cola.current = cola.current.then(async () => {
      try {
        acumulado.current = await ampliar(
          leerRegistros, acumulado.current, desdeDatos, hoy, (f) => sumarDias(f, -1))
        if (vigente) setCargado(acumulado.current)
      } catch (e) {
        if (vigente) setError(mensaje(e))
      }
    })
    return () => { vigente = false }
  }, [desdeDatos, hoy, intento])

  const listo = !!(definiciones && cargado && cargado.desde <= desdeDatos)
  const habitos = useMemo(
    () => (listo ? analizar(definiciones, cargado.registros, desde, hoy) : []),
    [listo, definiciones, cargado, desde, hoy])

  const actualizar = useCallback(() => {
    cola.current = cola.current.then(() => { acumulado.current = null })
    setCargado(null)
    setDefiniciones(null)
    setIntento((n) => n + 1)
  }, [])

  return {
    habitos, definiciones, registrosTareas: cargado?.tareas ?? [], desde, hoy,
    cargando: !listo && !error, error, actualizar,
  }
}

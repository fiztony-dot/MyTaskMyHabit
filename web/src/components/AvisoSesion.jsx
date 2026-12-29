import { useState, useSyncExternalStore } from 'react'
import { sesionSinComprobar } from '../api/client'
import { getMe } from '../api/auth'
import './AvisoSesion.css'

/** Banda mientras el servidor no puede comprobar la sesión: no se cierra, se deja reintentar. */
export default function AvisoSesion() {
  const visible = useSyncExternalStore(sesionSinComprobar.suscribir, sesionSinComprobar.leer)
  const [probando, setProbando] = useState(false)
  if (!visible) return null

  async function reintentar() {
    setProbando(true)
    try {
      await getMe()
      window.location.reload() // las pantallas vuelven a pedir lo que no llegó
    } catch {
      setProbando(false)
    }
  }

  return (
    <div className="aviso-sesion" role="alert">
      <span>No se ha podido comprobar tu sesión. Sigue iniciada.</span>
      <button type="button" onClick={reintentar} disabled={probando}>{probando ? 'Probando…' : 'Reintentar'}</button>
    </div>
  )
}

import { useCallback, useEffect, useState } from 'react'

// Lo que comparten los resúmenes de Inicio. Cada uno carga lo suyo: uno lento o con error no frena a los demás.

export const entero = (v) => Math.round(v).toLocaleString('es-ES', { useGrouping: 'always' })

export const Nota = ({ children }) => <p className="in-nota">{children}</p>
export const Cargando = () => <p className="in-nota" role="status">Cargando…</p>

export function Fallo({ texto, onReintentar }) {
  return (
    <div className="in-fallo" role="alert">
      <p>{texto}</p>
      <button type="button" onClick={onReintentar}>Reintentar</button>
    </div>
  )
}

export const Cifra = ({ valor, children }) => (
  <p className="in-cifra"><strong>{valor}</strong><span>{children}</span></p>
)

/** Una fila con barra: [parte] de 0 a 1. */
export const Barra = ({ nombre, parte, color, valor }) => (
  <div className="in-barra">
    <span className="in-corta" title={nombre}>{nombre}</span>
    <span className="in-pista"><i style={{ width: `${Math.min(100, Math.max(0, parte * 100))}%`, background: color }} /></span>
    <span>{valor}</span>
  </div>
)

/** [pedir] se llama al montar y al reintentar. */
export function useCarga(pedir) {
  const [estado, setEstado] = useState({ datos: null, fallo: null, cargando: true })
  const [intento, setIntento] = useState(0)
  useEffect(() => {
    let vigente = true
    setEstado({ datos: null, fallo: null, cargando: true })
    pedir()
      .then((datos) => vigente && setEstado({ datos, fallo: null, cargando: false }))
      .catch((fallo) => vigente && setEstado({ datos: null, fallo, cargando: false }))
    return () => { vigente = false }
  }, [pedir, intento])
  const reintentar = useCallback(() => setIntento((n) => n + 1), [])
  return { ...estado, reintentar }
}

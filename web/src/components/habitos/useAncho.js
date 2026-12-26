import { useCallback, useRef, useState } from 'react'

/** Ancho actual del elemento, para que las gráficas y los mapas se repartan el espacio. */
export function useAncho() {
  const [ancho, setAncho] = useState(0)
  const observador = useRef(null)
  const ref = useCallback((el) => {
    observador.current?.disconnect()
    if (!el) return
    setAncho(el.clientWidth)
    observador.current = new ResizeObserver(([e]) => setAncho(e.contentRect.width))
    observador.current.observe(el)
  }, [])
  return [ref, ancho]
}

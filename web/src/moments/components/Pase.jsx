import { useEffect, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../sesion'
import HighlightsSlideshow from './HighlightsSlideshow'

/** El pase de destacadas, que en la web se abre solo al entrar; aquí, con su botón. */
export default function Pase({ onCerrar }) {
  const { callApi } = useAuth()
  const [fotos, setFotos] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let vigente = true
    callApi((token) => api.highlights(token))
      .then((data) => vigente && setFotos(data))
      .catch((err) => vigente && setError(err.message || 'No se pudieron cargar las destacadas'))
    return () => { vigente = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const tecla = (e) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [onCerrar])

  if (fotos?.length) return <HighlightsSlideshow photos={fotos} onFinish={onCerrar} />
  return (
    <div className="orphan-action-backdrop" onClick={onCerrar}>
      <div className="orphan-action-sheet" onClick={(e) => e.stopPropagation()}>
        <p role="status">{error ?? (fotos ? 'Todavía no hay fotos destacadas.' : 'Cargando…')}</p>
        <button type="button" className="btn-secondary" onClick={onCerrar}>Cerrar</button>
      </div>
    </div>
  )
}

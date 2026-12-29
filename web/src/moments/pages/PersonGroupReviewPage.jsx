import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../sesion'
import { api } from '../api'
import Header from '../components/Header'

/**
 * Corrección: pantalla de revisión de un grupo pendiente — antes de ponerle nombre, el
 * usuario ve TODAS las fotos que Rekognition agrupó bajo esta persona y puede excluir
 * cualquiera que no lo sea (todas empiezan seleccionadas, tocar una la quita/vuelve a
 * poner). Confirmar solo aplica el nombre a las fotos seleccionadas — el resto queda
 * huérfana en el backend (person_id a NULL, ver PATCH /people/:id), disponible para un
 * futuro reprocesado o una reasignación manual, sin ninguna marca de "ignorada". Descartar
 * el grupo entero hace lo mismo con todas las fotos y borra la persona.
 */
export default function PersonGroupReviewPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { callApi } = useAuth()

  const [photos, setPhotos] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError(null)
    callApi((token) => api.personPhotos(token, id))
      .then((data) => {
        if (cancelled) return
        setPhotos(data)
        setSelectedIds(new Set(data.map((p) => p.id)))
      })
      .catch((err) => !cancelled && setError(err.message || 'No se pudieron cargar las fotos del grupo'))
      .finally(() => !cancelled && setIsLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  function toggle(photoId) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(photoId)) next.delete(photoId)
      else next.add(photoId)
      return next
    })
  }

  function confirm() {
    const trimmed = name.trim()
    if (!trimmed || busy) return
    setBusy(true)
    setError(null)
    callApi((token) => api.confirmPerson(token, id, trimmed, Array.from(selectedIds)))
      .then(() => navigate('/moments/personas'))
      .catch((err) => {
        setError(err.message || 'No se pudo confirmar')
        setBusy(false)
      })
  }

  function discard() {
    if (busy) return
    setBusy(true)
    setError(null)
    callApi((token) => api.dismissPerson(token, id))
      .then(() => navigate('/moments/personas'))
      .catch((err) => {
        setError(err.message || 'No se pudo descartar el grupo')
        setBusy(false)
      })
  }

  return (
    <div className="page" style={{ paddingBottom: 180 }}>
      <Header title="Revisar grupo" onBack={() => navigate('/moments/personas')} />
      <p className="review-hint">Toca una foto para excluirla si no es la misma persona</p>

      {error && <p className="login-error" style={{ margin: '0 20px 12px' }}>{error}</p>}

      {isLoading ? (
        <p className="muted-message">Cargando…</p>
      ) : (
        <div className="photo-grid" style={{ padding: '0 20px' }}>
          {photos.map((photo) => {
            const selected = selectedIds.has(photo.id)
            return (
              <button
                key={photo.id}
                type="button"
                className={`photo-tile photo-tile-select${selected ? '' : ' deselected'}`}
                onClick={() => toggle(photo.id)}
              >
                <img src={photo.thumbnailUrl} alt="" loading="lazy" />
                <span className={`photo-tile-checkmark${selected ? ' checked' : ''}`}>{selected ? '✓' : ''}</span>
              </button>
            )
          })}
        </div>
      )}

      <div className="review-actions">
        <input
          type="text"
          placeholder="Nombre de la persona"
          value={name}
          disabled={busy}
          onChange={(e) => setName(e.target.value)}
          className="review-name-input"
        />
        <div className="review-actions-row">
          <button type="button" className="btn-secondary" disabled={busy} onClick={discard}>
            Descartar grupo
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={busy || !name.trim() || selectedIds.size === 0}
            onClick={confirm}
          >
            Confirmar ({selectedIds.size})
          </button>
        </div>
      </div>
    </div>
  )
}

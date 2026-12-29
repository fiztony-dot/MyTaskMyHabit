import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../sesion'
import { api } from '../api'
import Header from '../components/Header'
import PersonAvatar from '../components/PersonAvatar'

/**
 * Corrección: caras sin persona asignada (person_id NULL en el backend) — las que el
 * usuario excluyó al confirmar un grupo a medias, o las que quedaron libres al descartar un
 * grupo entero. Tocar una abre una hoja inferior para asignarla a una persona ya confirmada
 * o descartarla definitivamente — a diferencia de descartar un grupo entero (que solo
 * desvincula), aquí sí se borra la cara para siempre.
 */
export default function OrphansPage() {
  const { callApi } = useAuth()
  const navigate = useNavigate()

  const [orphans, setOrphans] = useState([])
  const [confirmedPeople, setConfirmedPeople] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionTarget, setActionTarget] = useState(null)
  const [busyId, setBusyId] = useState(null)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError(null)
    Promise.all([callApi((token) => api.orphanFaces(token)), callApi((token) => api.people(token))])
      .then(([orphansData, peopleData]) => {
        if (cancelled) return
        setOrphans(orphansData)
        setConfirmedPeople(peopleData.filter((p) => p.confirmed))
      })
      .catch((err) => !cancelled && setError(err.message || 'No se pudieron cargar las caras sin asignar'))
      .finally(() => !cancelled && setIsLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [selectedIds, setSelectedIds] = useState(new Set())

  function toggleSelect(personId) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(personId)) next.delete(personId)
      else next.add(personId)
      return next
    })
  }

  // Corrección: asignar la foto de esta cara huérfana a VARIAS personas a la vez — la
  // propia cara huérfana se resuelve con la primera persona marcada (deja de ser huérfana);
  // las adicionales se añaden como caras manuales nuevas sobre la misma foto.
  function assignMultiple(orphan) {
    if (selectedIds.size === 0) return
    setBusyId(orphan.id)
    const idsList = [...selectedIds]
    callApi((token) => api.assignOrphanFace(token, orphan.id, idsList[0]))
      .then(() =>
        Promise.all(
          idsList.slice(1).map((extraId) => callApi((token) => api.assignPhotoToPerson(token, orphan.photoId, extraId, null)))
        )
      )
      .then(() => {
        setOrphans((prev) => prev.filter((o) => o.id !== orphan.id))
        setActionTarget(null)
        setSelectedIds(new Set())
      })
      .catch((err) => setError(err.message || 'No se pudo asignar la cara'))
      .finally(() => setBusyId(null))
  }

  function discard(orphan) {
    setBusyId(orphan.id)
    callApi((token) => api.discardOrphanFace(token, orphan.id))
      .then(() => {
        setOrphans((prev) => prev.filter((o) => o.id !== orphan.id))
        setActionTarget(null)
      })
      .catch((err) => setError(err.message || 'No se pudo descartar la cara'))
      .finally(() => setBusyId(null))
  }

  return (
    <div className="page">
      <Header title="Fotos sin catalogar" onBack={() => navigate('/moments/personas')} />
      <p className="review-hint">Toca una cara para asignarla a una persona o descartarla</p>

      {error && <p className="login-error" style={{ margin: '0 20px 12px' }}>{error}</p>}

      {isLoading ? (
        <p className="muted-message">Cargando…</p>
      ) : orphans.length === 0 ? (
        <p className="muted-message">Ninguna cara sin catalogar.</p>
      ) : (
        <div className="orphan-grid">
          {orphans.map((orphan) => (
            <button
              key={orphan.id}
              type="button"
              className="orphan-tile"
              disabled={busyId === orphan.id}
              onClick={() => {
                setSelectedIds(new Set())
                setActionTarget(orphan)
              }}
            >
              <PersonAvatar url={orphan.thumbnailUrl} boundingBox={orphan.boundingBox} className="orphan-tile-image" />
              {busyId === orphan.id && <span className="orphan-tile-busy" />}
            </button>
          ))}
        </div>
      )}

      {actionTarget && (
        <div className="orphan-action-backdrop" onClick={() => busyId !== actionTarget.id && setActionTarget(null)}>
          <div className="orphan-action-sheet" onClick={(e) => e.stopPropagation()}>
            <h3 className="orphan-action-title">¿Quién es?</h3>
            {confirmedPeople.length === 0 ? (
              <p className="review-hint" style={{ padding: 0, marginBottom: 14 }}>
                Todavía no hay ninguna persona confirmada a la que asignarla.
              </p>
            ) : (
              <>
                <p className="person-assign-hint">Marca una o varias personas y pulsa Aplicar</p>
                <div className="orphan-action-list">
                  {confirmedPeople.map((person) => {
                    const isChecked = selectedIds.has(person.id)
                    return (
                      <label key={person.id} className="person-assign-checkbox-item">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={busyId === actionTarget.id}
                          onChange={() => toggleSelect(person.id)}
                        />
                        <span className="person-assign-name">{person.name}</span>
                      </label>
                    )
                  })}
                </div>
              </>
            )}
            <div className="orphan-action-buttons">
              <button
                type="button"
                className="btn-secondary"
                disabled={busyId === actionTarget.id}
                onClick={() => setActionTarget(null)}
              >
                Cancelar
              </button>
              {confirmedPeople.length > 0 && (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={busyId === actionTarget.id || selectedIds.size === 0}
                  onClick={() => assignMultiple(actionTarget)}
                >
                  Aplicar
                </button>
              )}
              <button
                type="button"
                className="btn-secondary orphan-discard-btn"
                disabled={busyId === actionTarget.id}
                onClick={() => discard(actionTarget)}
              >
                Descartar definitivamente
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

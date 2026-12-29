import { useEffect, useState } from 'react'
import { useAuth } from '../sesion'
import { api } from '../api'

/**
 * Diálogo modal para asignar una foto a una o varias personas a la vez (checkboxes +
 * botón Aplicar) — una foto puede tener varias personas, así que hace falta poder marcar y
 * desmarcar varias antes de confirmar, en vez de cerrar el diálogo en el primer toque.
 *
 * @param {string} photoId - ID de la foto (para consultar las caras actuales)
 * @param {function} onApply - Callback con el Set de personIds que deben quedar asignados
 * @param {function} onCreate - Callback con nombre nuevo
 * @param {function} onClose - Cerrar el diálogo
 */
export default function PersonAssignDialog({ photoId, onApply, onCreate, onClose }) {
  const { callApi } = useAuth()
  const [people, setPeople] = useState([])
  const [currentFaces, setCurrentFaces] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showNewName, setShowNewName] = useState(false)
  const [newName, setNewName] = useState('')
  const [selectedIds, setSelectedIds] = useState(new Set())

  useEffect(() => {
    let cancelled = false
    Promise.all([
      callApi((token) => api.peopleList(token)),
      photoId ? callApi((token) => api.facesForPhoto(token, photoId)) : Promise.resolve([])
    ])
      .then(([peopleData, facesData]) => {
        if (cancelled) return
        setPeople(peopleData)
        setCurrentFaces(facesData)
        setSelectedIds(new Set(facesData.filter((f) => f.personId != null).map((f) => f.personId)))
      })
      .catch((err) => !cancelled && setError(err.message || 'Error al cargar personas'))
      .finally(() => !cancelled && setIsLoading(false))
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoId])

  const currentPersonNames = currentFaces
    .filter((f) => f.personId != null && f.personName)
    .map((f) => f.personName)
  const uniquePersonNames = [...new Set(currentPersonNames)]

  function toggle(personId) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(personId)) next.delete(personId)
      else next.add(personId)
      return next
    })
  }

  return (
    <div className="orphan-action-backdrop" onClick={onClose}>
      <div className="person-assign-sheet" onClick={(e) => e.stopPropagation()}>
        <h3 className="person-assign-title">Asignar a persona</h3>

        {uniquePersonNames.length > 0 && (
          <p className="person-assign-current">
            Actualmente: <strong>{uniquePersonNames.join(', ')}</strong>
          </p>
        )}
        <p className="person-assign-hint">Marca una o varias personas y pulsa Aplicar</p>

        {isLoading && <p className="muted-message">Cargando…</p>}
        {error && <p className="login-error" style={{ margin: '8px 0' }}>{error}</p>}

        {!isLoading && !error && (
          <div className="person-assign-list">
            {people.map((person) => {
              const isChecked = selectedIds.has(person.id)
              return (
                <label key={person.id} className={`person-assign-item person-assign-checkbox-item${isChecked ? ' person-assign-current-item' : ''}`}>
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggle(person.id)}
                  />
                  <span className="person-assign-name">{person.name}</span>
                  <span className="person-assign-count">{person.photoCount} fotos</span>
                </label>
              )
            })}
          </div>
        )}

        <div className="person-assign-footer">
          {showNewName ? (
            <div className="person-assign-create">
              <input
                type="text"
                className="person-assign-input"
                placeholder="Nombre de la persona"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                autoFocus
              />
              <button
                type="button"
                className="btn-secondary"
                disabled={!newName.trim()}
                onClick={() => onCreate(newName.trim())}
              >
                Crear y asignar
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="person-assign-new-btn"
              onClick={() => setShowNewName(true)}
            >
              + Crear persona nueva
            </button>
          )}
        </div>

        <div className="person-assign-actions-row">
          <button type="button" className="person-assign-cancel" onClick={onClose}>
            Cancelar
          </button>
          {!isLoading && !error && (
            <button type="button" className="btn-secondary" onClick={() => onApply(selectedIds)}>
              Aplicar
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

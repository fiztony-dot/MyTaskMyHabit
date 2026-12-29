import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../sesion'

export default function CollectionsPage() {
  const { session, activateCollection, elegida, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Recién entrado, se sigue donde se estaba; desde el botón de cambiar, a los álbumes
  const volver = session.porElegir ? pathname : '/moments/albumes'
  const [error, setError] = useState(null)
  const [pendingId, setPendingId] = useState(null)

  async function handleSelect(collectionId) {
    if (collectionId === session.activeCollectionId) {
      elegida()
      navigate(volver, { replace: true })
      return
    }
    setError(null)
    setPendingId(collectionId)
    try {
      await activateCollection(collectionId)
      navigate(volver, { replace: true })
    } catch (err) {
      setError(err.message || 'No se pudo cambiar de colección')
    } finally {
      setPendingId(null)
    }
  }

  return (
    <div className="page-centered">
      <div className="card mm-acceso">
        <p className="supertitle">MyMoments</p>
        <h1 className="page-title">Elige una colección</h1>

        <ul className="collection-list">
          {(session?.collections || []).map((collection) => (
            <li key={collection.id}>
              <button
                type="button"
                className="collection-item"
                onClick={() => handleSelect(collection.id)}
                disabled={pendingId !== null}
              >
                <span>
                  <span className="collection-name">{collection.name}</span>
                  <span className="collection-role">{collection.role === 'owner' ? 'Propietario' : 'Miembro'}</span>
                </span>
                {collection.id === session.activeCollectionId && <span className="check">✓</span>}
                {pendingId === collection.id && <span className="spinner-small" />}
              </button>
            </li>
          ))}
        </ul>

        {error && <p className="login-error">{error}</p>}

        <button type="button" className="btn-text" onClick={logout}>
          Cerrar sesión
        </button>
      </div>
    </div>
  )
}

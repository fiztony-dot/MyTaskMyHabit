import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../sesion'
import { api } from '../api'
import Header from '../components/Header'
import PersonAvatar from '../components/PersonAvatar'

// Iteración W5: equivalente en PWA de la pestaña "Personas" de Android (Iteración 19),
// mismos endpoints del backend. Sin credenciales AWS configuradas en Render, GET /people
// devuelve una lista vacía — la pantalla se ve igual que "sin personas todavía", sin
// necesitar un estado de error especial para ese caso.
export default function PersonasPage() {
  const { callApi } = useAuth()
  const navigate = useNavigate()

  const [people, setPeople] = useState([])
  const [orphanCount, setOrphanCount] = useState(0)
  // Mejora: "Fotos sin identificar" — fotos sin ninguna cara asociada en absoluto (ni por
  // Rekognition ni manual), distinto de las huérfanas de arriba (esas sí tienen una cara
  // detectada, solo que sin persona).
  const [unassignedCount, setUnassignedCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    setIsLoading(true)
    setError(null)
    callApi((token) => api.people(token))
      .then((data) => setPeople(data))
      .catch((err) => setError(err.message || 'No se pudieron cargar las personas'))
      .finally(() => setIsLoading(false))
    // Corrección: recuento de fotos sin catalogar para el acceso de arriba — secundario, un
    // fallo aquí no debe bloquear la pantalla principal (ya tiene su propio error de sobra).
    callApi((token) => api.orphanFaces(token))
      .then((data) => setOrphanCount(data.length))
      .catch(() => {})
    callApi((token) => api.unassignedPhotosCount(token))
      .then((data) => setUnassignedCount(data.count))
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pending = people.filter((p) => !p.confirmed)
  // Corrección: personas confirmadas en orden alfabético — antes seguían el orden del
  // backend (más fotos primero), que no ayudaba a encontrar a alguien concreto en una
  // cuadrícula grande.
  const confirmed = people
    .filter((p) => p.confirmed)
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'es', { sensitivity: 'base' }))

  function openPerson(person) {
    navigate(`/moments/personas/${person.id}`, { state: { person } })
  }

  return (
    <div className="page">
      <Header title="Personas" />

      {orphanCount > 0 && (
        <button type="button" className="orphans-entry" onClick={() => navigate('/moments/personas/huerfanas')}>
          <span>Fotos sin catalogar</span>
          <span className="orphans-entry-count">{orphanCount}</span>
        </button>
      )}
      {unassignedCount > 0 && (
        <button type="button" className="orphans-entry" onClick={() => navigate('/moments/personas/sin-identificar')}>
          <span>Fotos sin identificar</span>
          <span className="orphans-entry-count">{unassignedCount}</span>
        </button>
      )}

      {error && <p className="login-error" style={{ margin: '12px 20px' }}>{error}</p>}

      {isLoading ? (
        <p className="muted-message">Cargando…</p>
      ) : people.length === 0 ? (
        <p className="muted-message">Ninguna cara identificada todavía.</p>
      ) : (
        <>
          {pending.length > 0 && (
            <>
              <h2 className="section-heading">Por confirmar</h2>
              <div className="pending-list">
                {pending.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    className="pending-card pending-card-clickable"
                    onClick={() => navigate(`/moments/personas/${person.id}/revisar`)}
                  >
                    {person.coverPhotoUrl ? (
                      <PersonAvatar
                        url={person.coverPhotoUrl}
                        boundingBox={person.coverBoundingBox}
                        className="pending-thumb"
                      />
                    ) : (
                      <div className="pending-thumb-placeholder" />
                    )}
                    <div className="pending-body">
                      <span className="pending-title">Persona sin confirmar</span>
                      <span className="pending-count">
                        {person.photoCount} foto{person.photoCount === 1 ? '' : 's'} · toca para revisar
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}

          {confirmed.length > 0 && (
            <>
              {pending.length > 0 && <h2 className="section-heading">Personas</h2>}
              <div className="people-grid">
                {confirmed.map((person) => (
                  <button key={person.id} type="button" className="person-card" onClick={() => openPerson(person)}>
                    <div className="person-card-avatar">
                      {person.coverPhotoUrl ? (
                        <PersonAvatar
                          url={person.coverPhotoUrl}
                          boundingBox={person.coverBoundingBox}
                          className="person-avatar"
                        />
                      ) : (
                        <div className="person-avatar-placeholder">☺</div>
                      )}
                    </div>
                    <span className="person-card-name">{person.name}</span>
                    <span className="person-card-meta">
                      {person.photoCount} foto{person.photoCount === 1 ? '' : 's'}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

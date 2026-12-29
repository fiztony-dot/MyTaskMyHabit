import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../sesion'
import { api } from '../api'
import Header from '../components/Header'

function yearsAgoLabel(year) {
  const diff = new Date().getFullYear() - year
  return diff === 1 ? 'Hace 1 año' : `Hace ${diff} años`
}

// Entrada propia en la navegación principal (Iteración W4) — mismo GET /library/memories
// que ya usa MemoriesSection en Biblioteca, pero como pantalla completa en vez de una tira
// horizontal, para que "Tal día como hoy" sea accesible sin depender de estar en la
// pestaña Biblioteca.
export default function RecuerdosPage() {
  const { callApi } = useAuth()
  const navigate = useNavigate()
  const [memories, setMemories] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    callApi((token) => api.memories(token))
      .then((data) => !cancelled && setMemories(data.memories))
      .catch((err) => !cancelled && setError(err.message || 'No se pudieron cargar los recuerdos'))
      .finally(() => !cancelled && setIsLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="page">
      <Header title="Tal día como hoy" />

      {error && <p className="login-error" style={{ margin: '12px 20px' }}>{error}</p>}

      {isLoading ? (
        <p className="muted-message">Cargando…</p>
      ) : memories.length === 0 ? (
        <p className="muted-message">Sin recuerdos por hoy.</p>
      ) : (
        <div className="album-grid">
          {memories.map((memory) => (
            <button
              key={memory.year}
              type="button"
              className="album-card"
              onClick={() => navigate('/moments/foto/0', { state: { photos: memory.photos } })}
            >
              <img src={memory.photos[0].thumbnailUrl} alt="" loading="lazy" />
              <div className="album-card-overlay">
                <span className="album-card-name">{yearsAgoLabel(memory.year)}</span>
                <span className="album-card-meta">
                  {memory.photos.length} foto{memory.photos.length === 1 ? '' : 's'}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../sesion'
import { api } from '../api'
import Header from '../components/Header'
import PhotoGrid from '../components/PhotoGrid'

export default function SearchPage() {
  const { callApi } = useAuth()
  const navigate = useNavigate()

  const [query, setQuery] = useState('')
  const [photos, setPhotos] = useState([])
  const [hasSearched, setHasSearched] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)

  function runSearch(event) {
    event.preventDefault()
    const trimmed = query.trim()
    if (!trimmed) return
    setIsLoading(true)
    setError(null)
    setHasSearched(true)
    callApi((token) => api.search(token, trimmed))
      .then((data) => setPhotos(data.photos))
      .catch((err) => setError(err.message || 'No se pudo buscar'))
      .finally(() => setIsLoading(false))
  }

  function openPhoto(index) {
    navigate(`/moments/foto/${index}`, { state: { photos } })
  }

  return (
    <div className="page">
      <Header title="Búsqueda" onBack={() => navigate('/moments/biblioteca')} />

      <form onSubmit={runSearch} className="search-form">
        <input
          type="search"
          placeholder="Describe lo que buscas: playa, perro, atardecer…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
        <button type="submit" className="btn-primary" style={{ width: 'auto' }} disabled={isLoading || !query.trim()}>
          {isLoading ? '…' : 'Buscar'}
        </button>
      </form>

      {error && <p className="login-error" style={{ margin: '12px 20px' }}>{error}</p>}

      {isLoading ? (
        <p className="muted-message">Buscando…</p>
      ) : hasSearched && photos.length === 0 ? (
        <p className="muted-message">Sin resultados para "{query}".</p>
      ) : photos.length > 0 ? (
        <div style={{ padding: '0 20px' }}>
          <PhotoGrid photos={photos} onOpen={(photo) => openPhoto(photos.indexOf(photo))} />
        </div>
      ) : (
        <p className="muted-message">Busca por lo que aparece en la foto, no por nombre de archivo.</p>
      )}
    </div>
  )
}

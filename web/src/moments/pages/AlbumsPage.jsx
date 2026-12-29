import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../sesion'
import { api } from '../api'
import Header from '../components/Header'
import AlbumCard from '../components/AlbumCard'

export default function AlbumsPage() {
  const { callApi } = useAuth()
  const navigate = useNavigate()

  const [albums, setAlbums] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    callApi((token) => api.albums(token))
      .then((data) => !cancelled && setAlbums(data))
      .catch((err) => !cancelled && setError(err.message || 'No se pudieron cargar los álbumes'))
      .finally(() => !cancelled && setIsLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Agrupados por año descendente (el backend ya los ordena así, groupBy conserva el orden).
  const albumsByYear = useMemo(() => {
    const map = new Map()
    for (const album of albums) {
      const year = album.year ?? 'Sin año'
      if (!map.has(year)) map.set(year, [])
      map.get(year).push(album)
    }
    return Array.from(map.entries())
  }, [albums])

  // Primer año (el más reciente) expandido por defecto, el resto contraídos — mismo patrón
  // que la Vista de Sitios por país.
  const [expandedYears, setExpandedYears] = useState(null)
  const yearKeys = albumsByYear.map(([year]) => year).join('|')
  useEffect(() => {
    setExpandedYears(new Set(albumsByYear.slice(0, 1).map(([year]) => year)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yearKeys])

  function toggleYear(year) {
    setExpandedYears((prev) => {
      const next = new Set(prev)
      if (next.has(year)) next.delete(year)
      else next.add(year)
      return next
    })
  }

  return (
    <div className="page">
      <Header title="Álbumes" />

      {error && <p className="login-error" style={{ margin: '12px 20px' }}>{error}</p>}

      {isLoading ? (
        <p className="muted-message">Cargando…</p>
      ) : albums.length === 0 ? (
        <p className="muted-message">Todavía no hay álbumes.</p>
      ) : (
        albumsByYear.map(([year, yearAlbums]) => {
          const isExpanded = expandedYears?.has(year) ?? false
          return (
            <section key={year} className="date-group">
              <button
                type="button"
                className="country-heading"
                onClick={() => toggleYear(year)}
                aria-expanded={isExpanded}
              >
                {year}
                <span className={`country-heading-chevron${isExpanded ? ' expanded' : ''}`} aria-hidden="true">
                  ▾
                </span>
              </button>
              <div className={`country-body${isExpanded ? ' expanded' : ''}`}>
                <div>
                  <div className="album-grid">
                    {yearAlbums.map((album) => (
                      <AlbumCard key={album.id} album={album} onClick={() => navigate(`/moments/albumes/${encodeURIComponent(album.id)}`)} />
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )
        })
      )}
    </div>
  )
}

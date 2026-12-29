import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../sesion'
import { api } from '../api'
import Header from '../components/Header'
import PhotoGrid from '../components/PhotoGrid'
import { groupByDate } from '../utils/groupByDate'

export default function AlbumDetailPage() {
  const { albumId } = useParams()
  const { callApi } = useAuth()
  const navigate = useNavigate()

  const [photos, setPhotos] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError(null)
    callApi((token) => api.albumPhotos(token, albumId))
      .then((data) => !cancelled && setPhotos(data))
      .catch((err) => !cancelled && setError(err.message || 'No se pudo cargar el álbum'))
      .finally(() => !cancelled && setIsLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [albumId])

  const groups = useMemo(() => groupByDate(photos), [photos])
  const albumName = decodeURIComponent(albumId).split('/').pop()

  function openPhoto(index) {
    navigate(`/moments/foto/${index}`, { state: { photos } })
  }

  function startSlideshow() {
    if (photos.length === 0) return
    navigate('/moments/foto/0', { state: { photos, autoPlay: true } })
  }

  return (
    <div className="page">
      <Header title={albumName} onBack={() => navigate('/moments/albumes')} />

      {!isLoading && photos.length > 0 && (
        <div className="gallery-toolbar">
          <button type="button" className="btn-icon" onClick={startSlideshow}>
            ▶ Slideshow
          </button>
        </div>
      )}

      {error && <p className="login-error" style={{ margin: '12px 20px' }}>{error}</p>}

      {isLoading ? (
        <p className="muted-message">Cargando…</p>
      ) : groups.length === 0 ? (
        <p className="muted-message">Este álbum no tiene fotos.</p>
      ) : (
        groups.map((group) => (
          <section key={group.key} className="date-group">
            <h2 className="date-heading">{group.label}</h2>
            <PhotoGrid photos={group.photos} onOpen={(photo) => openPhoto(photos.indexOf(photo))} showPlace />
          </section>
        ))
      )}
    </div>
  )
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../sesion'
import { api } from '../api'
import Header from '../components/Header'
import PhotoGrid from '../components/PhotoGrid'
import MemoriesSection from '../components/MemoriesSection'
import { groupByDate } from '../utils/groupByDate'

const PAGE_SIZE = 60

export default function GalleryPage() {
  const { session, callApi } = useAuth()
  const navigate = useNavigate()

  const [years, setYears] = useState([])
  const [selectedYear, setSelectedYear] = useState(null)
  const [photos, setPhotos] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [isLoadingYears, setIsLoadingYears] = useState(true)
  const [isLoadingPhotos, setIsLoadingPhotos] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    setIsLoadingYears(true)
    callApi((token) => api.years(token))
      .then((data) => {
        if (cancelled) return
        setYears(data)
        setSelectedYear((current) => current ?? data[0] ?? null)
      })
      .catch((err) => !cancelled && setError(err.message || 'No se pudieron cargar los años'))
      .finally(() => !cancelled && setIsLoadingYears(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadPage = useCallback(
    (year, offset) => {
      setIsLoadingPhotos(true)
      setError(null)
      return callApi((token) => api.photos(token, { year, limit: PAGE_SIZE, offset }))
        .then((data) => {
          setPhotos((prev) => (offset === 0 ? data.photos : [...prev, ...data.photos]))
          setHasMore(Boolean(data.hasMore))
        })
        .catch((err) => setError(err.message || 'No se pudieron cargar las fotos'))
        .finally(() => setIsLoadingPhotos(false))
    },
    [callApi]
  )

  useEffect(() => {
    if (selectedYear == null) return
    setPhotos([])
    loadPage(selectedYear, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYear])

  const groups = useMemo(() => groupByDate(photos), [photos])

  const activeCollectionName = useMemo(() => {
    if (!session || (session.collections || []).length <= 1) return null
    return session.collections.find((c) => c.id === session.activeCollectionId)?.name ?? null
  }, [session])

  function openPhoto(index) {
    navigate(`/moments/foto/${index}`, { state: { photos } })
  }

  function startSlideshow() {
    if (photos.length === 0) return
    navigate('/moments/foto/0', { state: { photos, autoPlay: true } })
  }

  return (
    <div className="page">
      <Header title="Biblioteca" collectionName={activeCollectionName} showSearch />

      <MemoriesSection />

      {!isLoadingYears && photos.length > 0 && (
        <div className="gallery-toolbar">
          <button type="button" className="btn-icon" onClick={startSlideshow}>
            ▶ Slideshow
          </button>
        </div>
      )}

      {years.length > 1 && (
        <div className="year-chips">
          {years.map((year) => (
            <button
              key={year}
              className={`year-chip ${year === selectedYear ? 'year-chip-selected' : ''}`}
              onClick={() => setSelectedYear(year)}
            >
              {year}
            </button>
          ))}
        </div>
      )}

      {error && <p className="login-error" style={{ margin: '12px 20px' }}>{error}</p>}

      {isLoadingYears ? (
        <p className="muted-message">Cargando…</p>
      ) : groups.length === 0 && !isLoadingPhotos ? (
        <p className="muted-message">No hay fotos en este año.</p>
      ) : (
        <>
          {groups.map((group) => (
            <section key={group.key} className="date-group">
              <h2 className="date-heading">{group.label}</h2>
              <PhotoGrid
                photos={group.photos}
                onOpen={(photoInGroup) => openPhoto(photos.indexOf(photoInGroup))}
              />
            </section>
          ))}

          {hasMore && (
            <div className="load-more">
              <button
                className="btn-secondary"
                onClick={() => loadPage(selectedYear, photos.length)}
                disabled={isLoadingPhotos}
              >
                {isLoadingPhotos ? 'Cargando…' : 'Cargar más'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

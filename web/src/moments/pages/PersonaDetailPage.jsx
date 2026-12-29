import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../sesion'
import { api } from '../api'
import Header from '../components/Header'
import PhotoGrid from '../components/PhotoGrid'
import { groupByDate } from '../utils/groupByDate'
import { onRemovedFromPerson } from '../utils/photoEvents'

async function downloadPhoto(photo) {
  const response = await fetch(photo.url)
  if (!response.ok) throw new Error()
  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = photo.filename || `${photo.id.split('/').pop()}.jpg`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(objectUrl)
}

// A diferencia de SitioDetailPage (sitios se calculan en el cliente, sin id propio del
// backend), una persona sí tiene un id real y GET /people/:id/photos es un endpoint aparte
// — esta pantalla se basta a sí misma con solo el id de la URL, sin depender de
// location.state, para no romperse ante una recarga directa. Si venimos de PersonasPage
// (caso normal), location.state.person evita un parpadeo con el nombre en blanco mientras
// carga.
export default function PersonaDetailPage() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { callApi } = useAuth()

  const [person, setPerson] = useState(location.state?.person || null)
  const [photos, setPhotos] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)
  // Corrección: selección múltiple para descargar/compartir varias fotos de la persona a la
  // vez — mismo patrón visual (photo-tile-select/checkmark) que PersonGroupReviewPage, pero
  // aquí el propósito es descargar/compartir, no elegir qué fotos confirmar.
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [isBusy, setIsBusy] = useState(false)
  const [status, setStatus] = useState(null)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError(null)
    Promise.all([
      callApi((token) => api.personPhotos(token, id)),
      person ? Promise.resolve(null) : callApi((token) => api.people(token))
    ])
      .then(([photosData, peopleData]) => {
        if (cancelled) return
        setPhotos(photosData)
        if (peopleData) {
          const match = peopleData.find((p) => String(p.id) === String(id))
          if (match) setPerson(match)
        }
      })
      .catch((err) => !cancelled && setError(err.message || 'No se pudieron cargar las fotos de la persona'))
      .finally(() => !cancelled && setIsLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Corrección: desaparición en tiempo real al desvincular una foto desde el visor —
  // PhotoViewerPage.jsx emite este evento antes de volver (navigate(-1) no remonta este
  // componente ni relanza el useEffect de carga de arriba, así que sin esto la foto se
  // seguiría viendo hasta salir de Personas y volver a entrar).
  useEffect(() => {
    return onRemovedFromPerson(({ photoId, personId }) => {
      if (String(personId) !== String(id)) return
      setPhotos((prev) => prev.filter((p) => p.id !== photoId))
    })
  }, [id])

  const groups = useMemo(() => groupByDate(photos), [photos])

  function openPhoto(index) {
    navigate(`/moments/foto/${index}`, { state: { photos, personId: Number(id) } })
  }

  // Corrección: mismos controles/transiciones del visor de siempre — solo arranca ya en
  // marcha (ver location.state.autoPlay en PhotoViewerPage.jsx) en vez de esperar a que el
  // usuario pulse ▶ dentro del visor.
  function startSlideshow() {
    if (photos.length === 0) return
    navigate('/moments/foto/0', { state: { photos, autoPlay: true, personId: Number(id) } })
  }

  function toggleSelectionMode() {
    setSelectionMode((prev) => !prev)
    setSelectedIds(new Set())
  }

  function toggleSelect(photoId) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(photoId)) next.delete(photoId)
      else next.add(photoId)
      return next
    })
  }

  async function downloadSelected() {
    const targets = photos.filter((p) => selectedIds.has(p.id))
    if (targets.length === 0 || isBusy) return
    setIsBusy(true)
    setStatus('Descargando…')
    let succeeded = 0
    for (const photo of targets) {
      try {
        await downloadPhoto(photo)
        succeeded++
        // Pequeña pausa entre descargas — algunos navegadores bloquean descargas
        // automáticas seguidas si van demasiado pegadas sin un nuevo gesto del usuario.
        await new Promise((resolve) => setTimeout(resolve, 300))
      } catch {
        // sigue con el resto — el recuento final ya distingue éxito parcial de total
      }
    }
    setIsBusy(false)
    setStatus(
      succeeded === targets.length
        ? `${succeeded} foto(s) descargadas`
        : `${succeeded} de ${targets.length} foto(s) descargadas — algunas fallaron`
    )
    setTimeout(() => setStatus(null), 3000)
  }

  // Iteración W6: portada manual del grupo — el icono de chincheta en cada tile llama aquí
  // (PhotoGrid.jsx). No hace falta refrescar photos ni person tras guardar: la cuadrícula de
  // Personas relee coverPhotoUrl la próxima vez que se visite (GET /people), esta pantalla no
  // muestra ningún avatar propio que deba reflejar el cambio al instante.
  const [isSettingCover, setIsSettingCover] = useState(false)
  async function setCover(photo) {
    if (isSettingCover) return
    setIsSettingCover(true)
    setStatus('Actualizando portada…')
    try {
      await callApi((token) => api.setPersonCover(token, id, photo.id))
      setStatus('Portada actualizada')
    } catch (err) {
      setStatus(err.message || 'No se pudo actualizar la portada')
    }
    setIsSettingCover(false)
    setTimeout(() => setStatus(null), 2500)
  }

  async function shareSelected() {
    const targets = photos.filter((p) => selectedIds.has(p.id))
    if (targets.length === 0 || isBusy) return
    if (navigator.canShare) {
      setIsBusy(true)
      setStatus('Preparando…')
      try {
        const files = await Promise.all(
          targets.map(async (photo) => {
            const response = await fetch(photo.url)
            const blob = await response.blob()
            return new File([blob], photo.filename || `${photo.id.split('/').pop()}.jpg`, { type: blob.type })
          })
        )
        if (navigator.canShare({ files })) {
          await navigator.share({ files })
          setIsBusy(false)
          setStatus(null)
          return
        }
      } catch {
        // Cancelado por el usuario, o fallo preparando/compartiendo los archivos — no es un
        // error que mostrar, mismo criterio que compartir una sola foto (PhotoViewerPage.jsx).
        setIsBusy(false)
        setStatus(null)
        return
      }
      setIsBusy(false)
    }
    // El navegador no admite compartir varios archivos a la vez (o no tiene Web Share API) —
    // se descargan en su lugar en vez de dejar el botón sin hacer nada.
    await downloadSelected()
    setStatus('Compartir varias fotos no está disponible en este navegador — se han descargado en su lugar')
    setTimeout(() => setStatus(null), 4000)
  }

  return (
    <div className="page" style={selectionMode ? { paddingBottom: 100 } : undefined}>
      <Header title={person?.name || 'Persona desconocida'} onBack={() => navigate('/moments/personas')} />

      {!isLoading && photos.length > 0 && (
        <div className="persona-toolbar">
          <span className="persona-toolbar-count">
            {photos.length} foto{photos.length === 1 ? '' : 's'}
          </span>
          <div className="persona-toolbar-actions">
            {!selectionMode && (
              <button type="button" className="btn-icon" onClick={startSlideshow}>
                ▶ Slideshow
              </button>
            )}
            <button type="button" className="btn-icon" onClick={toggleSelectionMode}>
              {selectionMode ? 'Cancelar' : 'Seleccionar'}
            </button>
          </div>
        </div>
      )}

      {error && <p className="login-error" style={{ margin: '12px 20px' }}>{error}</p>}
      {status && <p className="review-hint" style={{ padding: '0 20px 12px' }}>{status}</p>}

      {isLoading ? (
        <p className="muted-message">Cargando…</p>
      ) : groups.length === 0 ? (
        <p className="muted-message">Ninguna foto de esta persona.</p>
      ) : (
        groups.map((group) => (
          <section key={group.key} className="date-group">
            <h2 className="date-heading">{group.label}</h2>
            <PhotoGrid
              photos={group.photos}
              onOpen={(photo) => openPhoto(photos.indexOf(photo))}
              showPlace
              selectionMode={selectionMode}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelect}
              onSetCover={setCover}
            />
          </section>
        ))
      )}

      {selectionMode && (
        <div className="review-actions">
          <div className="review-actions-row">
            <button
              type="button"
              className="btn-secondary"
              disabled={isBusy || selectedIds.size === 0}
              onClick={downloadSelected}
            >
              Descargar ({selectedIds.size})
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={isBusy || selectedIds.size === 0}
              onClick={shareSelected}
            >
              Compartir ({selectedIds.size})
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

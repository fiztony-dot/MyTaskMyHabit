import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ConToken, useAuth } from '../sesion'
import { tokenDe } from '../fotosInicio'
import { api } from '../api'
import PersonAssignDialog from '../components/PersonAssignDialog'
import { notifyRemovedFromPerson } from '../utils/photoEvents'

const SLIDESHOW_INTERVAL_MS = 4000
// Umbral en píxeles a partir del cual un touch se cuenta como swipe de verdad, no un toque
// accidental con algo de deriva del dedo.
const SWIPE_THRESHOLD_PX = 50

// Las fotos que llegan de Inicio pueden ser de otra colección: se ven y se tocan con el permiso de la suya
export default function PhotoViewerPage() {
  const { index } = useParams()
  const { state } = useLocation()
  const { session } = useAuth()
  const coleccion = state?.photos?.[Number(index)]?.coleccion
  if (coleccion === undefined || coleccion === session.activeCollectionId) return <Visor />
  const token = tokenDe(coleccion)
  // Tras recargar la página ya no está el permiso
  if (!token) return <Navigate to="/moments/albumes" replace />
  return <ConToken key={coleccion} token={token}><Visor /></ConToken>
}

function Visor() {
  const { index } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { callApi } = useAuth()

  const photos = location.state?.photos
  const currentIndex = Number(index)

  // Corrección: al abrir desde el botón "Slideshow" de PersonaDetailPage (u otro llamante
  // futuro), location.state.autoPlay arranca el pase directamente en vez de esperar a que
  // el usuario pulse ▶ — mismos controles/transiciones de siempre, solo cambia el estado
  // inicial. Se lee una sola vez al montar (useState con valor inicial, no un effect): el
  // componente no se remonta al navegar entre fotos con goTo() (misma ruta, solo cambia el
  // índice), así que isPlaying sigue su propio ciclo de vida normal después del arranque.
  const [isPlaying, setIsPlaying] = useState(Boolean(location.state?.autoPlay))
  const [status, setStatus] = useState(null)
  const [highlightedIds, setHighlightedIds] = useState(null)
  const [isTogglingHighlight, setIsTogglingHighlight] = useState(false)
  const [showPersonAssign, setShowPersonAssign] = useState(false)

  // Contexto de persona: si se abrió desde PersonaDetailPage, location.state puede traer
  // personId para saber que es una reasignación (cambiar de persona) en vez de una
  // asignación nueva.
  const personId = location.state?.personId || null

  // Fuente de verdad propia en vez de fiarse del isHighlight que trae cada foto: no todos
  // los listados lo incluyen (p.ej. /albums/:id/photos), y aunque lo incluyeran podría
  // haber quedado desactualizado desde que se cargó esa lista — mismo criterio que el fix
  // de la Iteración 17 en la app Android.
  useEffect(() => {
    let cancelled = false
    callApi((token) => api.highlights(token))
      .then((data) => !cancelled && setHighlightedIds(new Set(data.map((h) => h.photoId))))
      .catch(() => !cancelled && setHighlightedIds(new Set()))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Refresco de página / enlace directo a /foto/N sin haber pasado por la Biblioteca antes:
  // no hay lista de fotos que mostrar (viene por router state, no por URL) — se vuelve a la
  // galería en vez de romper. La W1 es de solo lectura y no persigue deep-linking a una foto
  // concreta entre sesiones.
  useEffect(() => {
    if (!photos || !photos[currentIndex]) {
      navigate('/moments/albumes', { replace: true })
    }
  }, [photos, currentIndex, navigate])

  const photo = photos?.[currentIndex]

  const goTo = useCallback(
    (nextIndex) => {
      if (!photos) return
      const clamped = (nextIndex + photos.length) % photos.length
      navigate(`/moments/foto/${clamped}`, { state: { photos, personId }, replace: true })
    },
    [photos, personId, navigate]
  )

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'ArrowRight') goTo(currentIndex + 1)
      else if (event.key === 'ArrowLeft') goTo(currentIndex - 1)
      else if (event.key === 'Escape') navigate(-1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [currentIndex, goTo, navigate])

  useEffect(() => {
    if (!isPlaying) return undefined
    const id = setInterval(() => goTo(currentIndex + 1), SLIDESHOW_INTERVAL_MS)
    return () => clearInterval(id)
  }, [isPlaying, currentIndex, goTo])

  // Swipe horizontal (siguiente/anterior) y hacia abajo (cerrar) — gestos táctiles pedidos
  // explícitamente para iPhone, además de los botones y las flechas del teclado que ya
  // existían. touchStart se guarda en un ref (no state) porque no necesita disparar
  // re-render, solo se lee al soltar el dedo.
  const touchStart = useRef(null)

  function onTouchStart(event) {
    const touch = event.touches[0]
    touchStart.current = { x: touch.clientX, y: touch.clientY }
  }

  function onTouchEnd(event) {
    const start = touchStart.current
    touchStart.current = null
    if (!start) return
    const touch = event.changedTouches[0]
    const deltaX = touch.clientX - start.x
    const deltaY = touch.clientY - start.y

    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > SWIPE_THRESHOLD_PX) {
      goTo(deltaX < 0 ? currentIndex + 1 : currentIndex - 1)
    } else if (deltaY > SWIPE_THRESHOLD_PX * 1.5 && Math.abs(deltaY) > Math.abs(deltaX)) {
      navigate(-1)
    }
  }

  const dateLabel = useMemo(() => {
    if (!photo) return ''
    return new Intl.DateTimeFormat('es-ES', { dateStyle: 'long' }).format(new Date(photo.date))
  }, [photo])

  async function handleDownload() {
    if (!photo) return
    setStatus('Descargando…')
    try {
      const response = await fetch(photo.url)
      if (!response.ok) throw new Error()
      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = photo.filename || 'foto.jpg'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(objectUrl)
      setStatus('Descargada')
    } catch {
      // CORS u otro fallo de red: se abre la foto en una pestaña nueva para que se pueda
      // guardar a mano (mantener pulsado en iPhone) en vez de dejar el botón sin hacer nada.
      window.open(photo.url, '_blank', 'noopener')
      setStatus('Abierta en una pestaña nueva — mantén pulsada la imagen para guardarla')
    } finally {
      setTimeout(() => setStatus(null), 3000)
    }
  }

  async function handleToggleHighlight() {
    if (!photo || isTogglingHighlight || highlightedIds == null) return
    const isHighlighted = highlightedIds.has(photo.id)
    setIsTogglingHighlight(true)
    try {
      if (isHighlighted) {
        await callApi((token) => api.unmarkHighlight(token, photo.id))
      } else {
        await callApi((token) => api.markHighlight(token, photo.id, photo.albumId ?? null))
      }
      setHighlightedIds((prev) => {
        const next = new Set(prev)
        if (isHighlighted) next.delete(photo.id)
        else next.add(photo.id)
        return next
      })
    } catch (err) {
      setStatus(err.message || 'No se pudo actualizar la destacada')
      setTimeout(() => setStatus(null), 3000)
    } finally {
      setIsTogglingHighlight(false)
    }
  }

  async function handleShare() {
    if (!photo) return
    if (navigator.share) {
      try {
        await navigator.share({ url: photo.url, title: photo.filename })
      } catch {
        // Cancelado por el usuario — no es un error que mostrar.
      }
      return
    }
    try {
      await navigator.clipboard.writeText(photo.url)
      setStatus('Enlace copiado')
    } catch {
      setStatus(photo.url)
    } finally {
      setTimeout(() => setStatus(null), 3000)
    }
  }

  async function handleApplyPersons(newSelectedIds) {
    if (!photo) return
    setShowPersonAssign(false)
    setStatus('Actualizando…')
    try {
      const faces = await callApi((token) => api.facesForPhoto(token, photo.id))
      const currentAssignedIds = new Set(faces.filter((f) => f.personId != null).map((f) => f.personId))
      const toAdd = [...newSelectedIds].filter((id) => !currentAssignedIds.has(id))
      const toRemove = [...currentAssignedIds].filter((id) => !newSelectedIds.has(id))

      for (const removeId of toRemove) {
        const face = faces.find((f) => f.personId === removeId)
        if (face) await callApi((token) => api.reassignFace(token, face.id, null))
      }
      for (const addId of toAdd) {
        await callApi((token) => api.assignPhotoToPerson(token, photo.id, addId, null))
      }

      // Si estamos dentro de la galería de una persona y esa persona se desmarcó, la foto
      // ya no pertenece aquí — se avisa a PersonaDetailPage para que la quite de su lista al
      // instante (React Router no remonta el componente al volver, así que su propio estado
      // seguiría mostrando la foto sin este aviso) y luego se vuelve, igual que en Android.
      if (personId != null && toRemove.includes(personId)) {
        notifyRemovedFromPerson(photo.id, personId)
        setStatus('Foto quitada de esta persona')
        setTimeout(() => navigate(-1), 1000)
        return
      }
      setStatus('Personas actualizadas')
    } catch (err) {
      setStatus(err.message || 'No se pudo asignar')
    }
    setTimeout(() => setStatus(null), 3000)
  }

  async function handleCreateAndAssign(newName) {
    if (!photo) return
    setShowPersonAssign(false)
    setStatus('Creando persona…')
    try {
      await callApi((token) => api.assignPhotoToPerson(token, photo.id, null, newName))
      setStatus(`Asignada a "${newName}"`)
    } catch (err) {
      setStatus(err.message || 'No se pudo crear la persona')
    }
    setTimeout(() => setStatus(null), 3000)
  }

  const viewerRef = useRef(null)
  const [controlsVisible, setControlsVisible] = useState(!isPlaying)
  const controlsTimeout = useRef(null)

  // En modo slideshow, intentar pantalla completa al montar (funciona si el navegador
  // aún conserva el contexto del gesto del usuario que disparó la navegación).
  useEffect(() => {
    if (isPlaying && viewerRef.current) {
      const el = viewerRef.current
      if (el.requestFullscreen && !document.fullscreenElement) {
        el.requestFullscreen().catch(() => {})
      } else if (el.webkitRequestFullscreen && !document.webkitFullscreenElement) {
        el.webkitRequestFullscreen()
      }
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-ocultar controles tras 3 segundos
  useEffect(() => {
    if (controlsVisible) {
      controlsTimeout.current = setTimeout(() => setControlsVisible(false), 3000)
    }
    return () => clearTimeout(controlsTimeout.current)
  }, [controlsVisible, currentIndex])

  if (!photo) return null
  const displayUrl = photo.slideshowUrl || photo.url

  function toggleControls(e) {
    // No togglear si el clic fue en un botón o nav
    if (e.target.closest('button') || e.target.closest('[role="button"]')) return
    setControlsVisible((v) => !v)
  }

  // Doble-clic/toque para entrar/salir de pantalla completa real del navegador
  function handleDoubleClick() {
    const el = viewerRef.current
    if (!el) return
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)
    } else {
      (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)
    }
  }

  return (
    <div className="viewer" ref={viewerRef} onClick={toggleControls} onDoubleClick={handleDoubleClick}>
      <div className={`viewer-topbar${controlsVisible ? '' : ' viewer-hidden'}`}>
        <button type="button" className="btn-icon" onClick={() => navigate(-1)} aria-label="Volver">
          ←
        </button>
        <span className="viewer-date">{dateLabel}</span>
        <span className="viewer-counter">
          {currentIndex + 1} / {photos.length}
        </span>
      </div>

      <div className="viewer-stage" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <button className="viewer-nav viewer-nav-prev" onClick={() => goTo(currentIndex - 1)} aria-label="Anterior">
          ‹
        </button>

        {photo.resourceType === 'video' ? (
          <video src={photo.url} controls autoPlay className="viewer-media" />
        ) : (
          <img src={displayUrl} alt="" className="viewer-media" />
        )}

        <button className="viewer-nav viewer-nav-next" onClick={() => goTo(currentIndex + 1)} aria-label="Siguiente">
          ›
        </button>
      </div>

      {status && <div className="viewer-toast">{status}</div>}

      <div className={`viewer-toolbar${controlsVisible ? '' : ' viewer-hidden'}`}>
        <button
          type="button"
          className={`btn-icon ${highlightedIds?.has(photo.id) ? 'btn-icon-active' : ''}`}
          onClick={handleToggleHighlight}
          disabled={highlightedIds == null || isTogglingHighlight}
          aria-label={highlightedIds?.has(photo.id) ? 'Quitar de destacadas' : 'Marcar como destacada'}
        >
          {highlightedIds?.has(photo.id) ? '★' : '☆'}
        </button>
        <button type="button" className="btn-icon" onClick={() => setShowPersonAssign(true)}>
          👤 Persona
        </button>
        <button type="button" className="btn-icon" onClick={() => setIsPlaying((p) => !p)}>
          {isPlaying ? '⏸ Pausar' : '▶ Slideshow'}
        </button>
        <button type="button" className="btn-icon" onClick={handleDownload}>
          ⬇ Descargar
        </button>
        <button type="button" className="btn-icon" onClick={handleShare}>
          ↗ Compartir
        </button>
      </div>

      {showPersonAssign && (
        <PersonAssignDialog
          photoId={photo.id}
          onApply={handleApplyPersons}
          onCreate={handleCreateAndAssign}
          onClose={() => setShowPersonAssign(false)}
        />
      )}
    </div>
  )
}

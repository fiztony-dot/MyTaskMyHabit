import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../sesion'
import { api } from '../api'
import Header from '../components/Header'
import PhotoGrid from '../components/PhotoGrid'
import PersonAssignDialog from '../components/PersonAssignDialog'

/**
 * Mejora: "Fotos sin identificar" — fotos sin ninguna cara asociada en absoluto (ni por
 * Rekognition ni manual): incluye tanto fotos que Rekognition procesó sin detectar ninguna
 * cara como fotos nunca procesadas. Distinto de OrphansPage ("Fotos sin catalogar" — esas sí
 * tienen alguna cara detectada, solo que sin persona). Selección múltiple (mismo patrón de
 * botón "Seleccionar"/"Cancelar" que PersonaDetailPage, sin pulsación larga — no se usa en
 * ningún otro sitio de la PWA) + "Asignar persona" reutilizando PersonAssignDialog, el mismo
 * selector que ya usa el visor de fotos.
 */
export default function UnassignedPhotosPage() {
  const { callApi } = useAuth()
  const navigate = useNavigate()

  const [photos, setPhotos] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)
  const [status, setStatus] = useState(null)
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [showAssign, setShowAssign] = useState(false)
  const [isBusy, setIsBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError(null)
    callApi((token) => api.unassignedPhotos(token))
      .then((data) => !cancelled && setPhotos(data))
      .catch((err) => !cancelled && setError(err.message || 'No se pudieron cargar las fotos sin identificar'))
      .finally(() => !cancelled && setIsLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

  const allSelected = photos.length > 0 && selectedIds.size === photos.length
  function toggleSelectAll() {
    setSelectedIds(allSelected ? new Set() : new Set(photos.map((p) => p.id)))
  }

  function openPhoto(index) {
    navigate(`/moments/foto/${index}`, { state: { photos } })
  }

  function finishAssign(count, label) {
    setPhotos((prev) => prev.filter((p) => !selectedIds.has(p.id)))
    setStatus(`${count} foto(s) asignadas${label ? ` a "${label}"` : ''}`)
    setShowAssign(false)
    setSelectionMode(false)
    setSelectedIds(new Set())
    setTimeout(() => setStatus(null), 3000)
  }

  // Mejora: "Marcar sin personas" — el usuario indica explícitamente que no hay nadie que
  // identificar. Sin diálogo de confirmación (a diferencia de un borrado real): no borra
  // nada, solo excluye la foto de esta lista de forma persistente. Desaparece de la vista al
  // instante, igual que al asignar a persona.
  async function markNoPeople() {
    if (isBusy || selectedIds.size === 0) return
    setIsBusy(true)
    const targetIds = [...selectedIds]
    try {
      await callApi((token) => api.markNoPeople(token, targetIds))
      setPhotos((prev) => prev.filter((p) => !selectedIds.has(p.id)))
      setStatus(`${targetIds.length} foto(s) marcadas como sin personas`)
      setSelectionMode(false)
      setSelectedIds(new Set())
      setTimeout(() => setStatus(null), 3000)
    } catch (err) {
      setError(err.message || 'No se pudo marcar la selección')
    }
    setIsBusy(false)
  }

  // Corrección: llamadas en secuencia, no en paralelo — con varias fotos y varias personas a
  // la vez, disparar todas las peticiones de golpe satura el mismo backend que ya se cuida
  // de no hacer en otros lotes de esta app (ver updatePhotoMetadataBatch en Android, aquí sin
  // equivalente en el cliente web todavía).
  async function applyAssign(personIds) {
    if (personIds.size === 0 || isBusy) return
    setIsBusy(true)
    const targetIds = [...selectedIds]
    try {
      for (const personId of personIds) {
        for (const photoId of targetIds) {
          await callApi((token) => api.assignPhotoToPerson(token, photoId, personId, null))
        }
      }
      finishAssign(targetIds.length)
    } catch (err) {
      setError(err.message || 'No se pudo asignar')
    }
    setIsBusy(false)
  }

  async function createAndAssign(newName) {
    if (isBusy) return
    setIsBusy(true)
    const targetIds = [...selectedIds]
    try {
      // La primera llamada crea (o fusiona por nombre, ver backend) la persona nueva y
      // devuelve su personId — las demás fotos se asignan a ese mismo id ya resuelto, para
      // no arriesgar crear una persona duplicada por cada foto del lote.
      const first = await callApi((token) => api.assignPhotoToPerson(token, targetIds[0], null, newName))
      for (const photoId of targetIds.slice(1)) {
        await callApi((token) => api.assignPhotoToPerson(token, photoId, first.personId, null))
      }
      finishAssign(targetIds.length, newName)
    } catch (err) {
      setError(err.message || 'No se pudo crear la persona')
    }
    setIsBusy(false)
  }

  return (
    <div className="page" style={selectionMode ? { paddingBottom: 100 } : undefined}>
      <Header title="Fotos sin identificar" onBack={() => navigate('/moments/personas')} />

      {!isLoading && photos.length > 0 && (
        <div className="persona-toolbar">
          <span className="persona-toolbar-count">
            {photos.length} foto{photos.length === 1 ? '' : 's'}
          </span>
          <div className="persona-toolbar-actions">
            {selectionMode && (
              <button type="button" className="btn-icon" onClick={toggleSelectAll}>
                {allSelected ? 'Deseleccionar todas' : 'Seleccionar todas'}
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
      ) : photos.length === 0 ? (
        <p className="muted-message">No hay fotos sin identificar.</p>
      ) : (
        <PhotoGrid
          photos={photos}
          onOpen={(photo) => openPhoto(photos.indexOf(photo))}
          selectionMode={selectionMode}
          selectedIds={selectedIds}
          onToggleSelect={toggleSelect}
        />
      )}

      {selectionMode && (
        <div className="review-actions">
          <div className="review-actions-row">
            <button
              type="button"
              className="btn-secondary"
              disabled={isBusy || selectedIds.size === 0}
              onClick={() => setShowAssign(true)}
            >
              Asignar persona ({selectedIds.size})
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={isBusy || selectedIds.size === 0}
              onClick={markNoPeople}
            >
              Sin personas ({selectedIds.size})
            </button>
          </div>
        </div>
      )}

      {showAssign && (
        <PersonAssignDialog
          photoId={[...selectedIds][0]}
          onApply={applyAssign}
          onCreate={createAndAssign}
          onClose={() => !isBusy && setShowAssign(false)}
        />
      )}
    </div>
  )
}

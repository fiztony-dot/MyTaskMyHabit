// Corrección: showPlace (bajo cada miniatura, solo si el propio objeto photo ya trae
// placeName — no hace ninguna llamada nueva, usa el valor que el backend ya resuelve al
// geocodificar la foto) y selectionMode/selectedIds/onToggleSelect (para elegir varias
// fotos y descargarlas/compartirlas en lote) son opt-in — por defecto false/sin definir, así
// que AlbumDetailPage.jsx y SearchPage.jsx (los otros dos consumidores de este componente)
// siguen exactamente igual sin tocarlos.
//
// Iteración W6: onSetCover, también opt-in — solo PersonaDetailPage.jsx lo pasa. Muestra un
// icono de chincheta en la esquina opuesta a la estrella/checkmark; oculto en selectionMode
// (ahí el toque ya tiene otro significado). Va en un <span> con onClick en vez de un <button>
// anidado dentro del <button> de la tile, que sería HTML inválido.
export default function PhotoGrid({
  photos,
  onOpen,
  showPlace = false,
  selectionMode = false,
  selectedIds,
  onToggleSelect,
  onSetCover
}) {
  return (
    <div className="photo-grid">
      {photos.map((photo) => {
        const isSelected = selectionMode && selectedIds?.has(photo.id)
        return (
          <button
            key={photo.id}
            type="button"
            className={`photo-tile${selectionMode ? ' photo-tile-select' : ''}${selectionMode && !isSelected ? ' deselected' : ''}`}
            onClick={() => (selectionMode ? onToggleSelect(photo.id) : onOpen(photo))}
            aria-label={photo.filename}
          >
            <img src={photo.thumbnailUrl} alt="" loading="lazy" />
            {photo.resourceType === 'video' && <span className="photo-tile-video">▶</span>}
            {photo.isHighlight && <span className="photo-tile-star">★</span>}
            {showPlace && photo.placeName && <span className="photo-tile-place">{photo.placeName}</span>}
            {selectionMode && (
              <span className={`photo-tile-checkmark${isSelected ? ' checked' : ''}`}>{isSelected ? '✓' : ''}</span>
            )}
            {onSetCover && !selectionMode && (
              <span
                className="photo-tile-cover-btn"
                role="button"
                tabIndex={0}
                aria-label="Usar como portada"
                onClick={(event) => {
                  event.stopPropagation()
                  onSetCover(photo)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.stopPropagation()
                    event.preventDefault()
                    onSetCover(photo)
                  }
                }}
              >
                📌
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

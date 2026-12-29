const MONTH_NAMES = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'
]

export default function AlbumCard({ album, onClick }) {
  return (
    <button type="button" className="album-card" onClick={onClick}>
      {album.coverUrl ? (
        <img src={album.coverUrl} alt="" loading="lazy" />
      ) : (
        <div className="album-card-placeholder" />
      )}
      <div className="album-card-overlay">
        <span className="album-card-name">{album.name}</span>
        <span className="album-card-meta">
          {album.month != null && `${MONTH_NAMES[album.month - 1]} · `}
          {album.photoCount} foto{album.photoCount === 1 ? '' : 's'}
        </span>
      </div>
    </button>
  )
}

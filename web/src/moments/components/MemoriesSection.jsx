import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../sesion'
import { api } from '../api'

function yearsAgoLabel(year) {
  const diff = new Date().getFullYear() - year
  return diff === 1 ? 'Hace 1 año' : `Hace ${diff} años`
}

// "Tal día como hoy" (Iteración W3) — fotos del mismo día y mes en años anteriores,
// visible en la parte superior de Biblioteca, justo debajo del slideshow de bienvenida:
// misma franja de "entrada a la app" que los highlights, pero como sección propia en vez
// de fusionarse con ese slideshow.
export default function MemoriesSection() {
  const { callApi } = useAuth()
  const navigate = useNavigate()
  const [memories, setMemories] = useState([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    callApi((token) => api.memories(token))
      .then((data) => !cancelled && setMemories(data.memories))
      .catch(() => {})
      .finally(() => !cancelled && setIsLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Mientras carga no se muestra nada (evita un parpadeo del mensaje vacío antes de saber
  // si hay recuerdos de verdad) — una vez resuelto, la sección siempre aparece, con
  // recuerdos o con el mensaje de que no los hay hoy, igual criterio que Recuerdos en la
  // app Android ("Sin recuerdos por hoy" en vez de una sección que parece no existir).
  if (isLoading) return null

  return (
    <section className="memories-section">
      <h2 className="date-heading" style={{ padding: '0 20px' }}>Tal día como hoy</h2>
      {memories.length === 0 ? (
        <p className="muted-message" style={{ padding: '0 20px 8px', textAlign: 'left' }}>
          Sin recuerdos por hoy.
        </p>
      ) : (
        <div className="memories-scroll">
          {memories.map((memory) => (
            <button
              key={memory.year}
              type="button"
              className="memory-card"
              onClick={() => navigate('/moments/foto/0', { state: { photos: memory.photos } })}
            >
              <img src={memory.photos[0].thumbnailUrl} alt="" loading="lazy" />
              <div className="memory-card-overlay">
                <span className="memory-card-label">{yearsAgoLabel(memory.year)}</span>
                <span className="memory-card-meta">
                  {memory.photos.length} foto{memory.photos.length === 1 ? '' : 's'}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

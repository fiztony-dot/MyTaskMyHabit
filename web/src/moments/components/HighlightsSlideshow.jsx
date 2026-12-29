import { useEffect, useState } from 'react'

const SLIDE_DURATION_MS = 3800
// No tiene sentido cargar de golpe todos los highlights de la colección (puede haber
// decenas) solo para una intro de unos segundos — con las primeras bastan para dar la
// sensación de "bienvenida" sin pedir de más.
const MAX_SLIDES = 20

export default function HighlightsSlideshow({ photos, onFinish }) {
  const slides = photos.slice(0, MAX_SLIDES)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (slides.length === 0) {
      onFinish()
      return undefined
    }
    // onFinish (setState del padre WelcomeGate) se llama aquí, directamente en el callback
    // del timer, y nunca dentro del updater de setIndex — React invoca los updaters durante
    // la fase de render, y llamar ahí al setState de otro componente dispara el aviso
    // "Cannot update a component while rendering a different component".
    const isLastSlide = index + 1 >= slides.length
    const timer = setTimeout(() => {
      if (isLastSlide) onFinish()
      else setIndex((current) => current + 1)
    }, SLIDE_DURATION_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, slides.length])

  if (slides.length === 0) return null
  const photo = slides[index]

  return (
    <div className="welcome-slideshow">
      <img key={photo.photoId} src={photo.url} alt="" className="welcome-slideshow-img" />
      <div className="welcome-slideshow-scrim" />
      <div className="welcome-slideshow-content">
        <p className="supertitle">MyMoments</p>
        <h1 className="page-title">Destacadas</h1>
      </div>
      <button type="button" className="welcome-slideshow-skip" onClick={onFinish}>
        Saltar
      </button>
    </div>
  )
}

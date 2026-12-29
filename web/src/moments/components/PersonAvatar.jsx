import { useEffect, useState } from 'react'

// Corrección (Iteración 19): recorta el avatar circular a la cara detectada por Rekognition
// (con un margen alrededor) en vez de mostrar la foto entera — mismo bounding box y mismo
// margen que ya usa Android (ver PersonAvatar en ui/people/PersonasScreen.kt). Se hace con
// background-image + background-size/position en un <div> en vez de un <img>: permite
// "hacer zoom" a una sub-región concreta sin tener que recortar la imagen de verdad en el
// servidor. El cálculo necesita las dimensiones reales de la imagen (distintas en cada eje,
// una cara casi nunca es cuadrada en fracción de imagen) para no deformarla — se averiguan
// precargando la imagen con un Image() oculto; mientras tanto, o si no hay boundingBox
// (fotos indexadas antes de esta corrección), se muestra la imagen sin recortar.
const FACE_CROP_MARGIN = 0.6

function clamp(value, min, max) {
  if (max < min) return min
  return Math.min(Math.max(value, min), max)
}

export default function PersonAvatar({ url, boundingBox, className }) {
  const [naturalSize, setNaturalSize] = useState(null)

  useEffect(() => {
    setNaturalSize(null)
    if (!url || !boundingBox) return
    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (!cancelled) setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight })
    }
    img.src = url
    return () => {
      cancelled = true
    }
  }, [url, boundingBox])

  if (!url) return null

  if (!boundingBox || !naturalSize || naturalSize.width <= 0 || naturalSize.height <= 0) {
    return <img src={url} alt="" className={className} />
  }

  const { width: imageWidth, height: imageHeight } = naturalSize
  const boxLeftPx = boundingBox.left * imageWidth
  const boxTopPx = boundingBox.top * imageHeight
  const boxWidthPx = boundingBox.width * imageWidth
  const boxHeightPx = boundingBox.height * imageHeight
  const faceCenterX = boxLeftPx + boxWidthPx / 2
  const faceCenterY = boxTopPx + boxHeightPx / 2
  const rawSide = Math.max(boxWidthPx, boxHeightPx) * (1 + FACE_CROP_MARGIN * 2)
  const targetSide = Math.min(rawSide, imageWidth, imageHeight)
  const targetLeftPx = clamp(faceCenterX - targetSide / 2, 0, imageWidth - targetSide)
  const targetTopPx = clamp(faceCenterY - targetSide / 2, 0, imageHeight - targetSide)

  // Fracciones del recorte cuadrado por eje — distintas entre sí salvo que la imagen sea
  // cuadrada, porque targetSide (en píxeles) se expresa como fracción de anchos/altos
  // distintos. Necesario para no estirar la cara al escalar cada eje por separado.
  const targetWidthNorm = targetSide / imageWidth
  const targetHeightNorm = targetSide / imageHeight
  const targetLeftNorm = targetLeftPx / imageWidth
  const targetTopNorm = targetTopPx / imageHeight

  const bgSizeX = 100 / targetWidthNorm
  const bgSizeY = 100 / targetHeightNorm
  const bgPosX = targetWidthNorm >= 1 ? 50 : (100 * targetLeftNorm) / (1 - targetWidthNorm)
  const bgPosY = targetHeightNorm >= 1 ? 50 : (100 * targetTopNorm) / (1 - targetHeightNorm)

  // Fix: los nombres de álbum reales de esta cuenta llevan espacios ("202111 - Por el Norte
  // P/IMG_...jpg"), y las URLs del CDN los conservan tal cual, sin codificar — un
  // background-image: url(...) SIN COMILLAS rompe con espacios (CSS lo descarta en
  // silencio, sin error visible, dejando el div en blanco); un <img src> nunca tuvo este
  // problema porque los atributos HTML no necesitan este escapado. Envolver la URL entre
  // comillas dobles arregla el caso normal; se escapan comillas/backslashes sueltos por si
  // acaso, aunque no deberían aparecer en una URL de este CDN.
  const escapedUrl = url.replace(/\\/g, '\\\\').replace(/"/g, '\\"')

  return (
    <div
      className={className}
      role="img"
      aria-label=""
      style={{
        backgroundImage: `url("${escapedUrl}")`,
        backgroundSize: `${bgSizeX}% ${bgSizeY}%`,
        backgroundPosition: `${bgPosX}% ${bgPosY}%`,
        backgroundRepeat: 'no-repeat'
      }}
    />
  )
}

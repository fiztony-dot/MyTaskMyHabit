const MERGE_DISTANCE_METERS = 2000
const EARTH_RADIUS_METERS = 6371000

function toRad(deg) {
  return (deg * Math.PI) / 180
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const sinLat = Math.sin(dLat / 2)
  const sinLon = Math.sin(dLon / 2)
  const a = sinLat * sinLat + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sinLon * sinLon
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return EARTH_RADIUS_METERS * c
}

function representativePhoto(photos) {
  const highlighted = photos.filter((p) => p.isHighlight)
  const pool = highlighted.length > 0 ? highlighted : photos
  return pool.reduce((best, p) => (best == null || p.date > best.date ? p : best), null)
}

// Agrupa por el nombre EFECTIVO (el override si lo hay, si no el geocodificado) — mismo
// criterio que buildNamedPlaces en SitiosScreen.kt (Android).
function buildNamedPlaces(photos, overrides) {
  const groups = new Map()
  for (const photo of photos) {
    if (!photo.placeName || photo.latitude == null || photo.longitude == null) continue
    const effectiveName = overrides[photo.placeName] || photo.placeName
    if (!groups.has(effectiveName)) groups.set(effectiveName, [])
    groups.get(effectiveName).push(photo)
  }

  return Array.from(groups.entries()).map(([effectiveName, groupPhotos]) => {
    const rawNames = new Set(groupPhotos.map((p) => p.placeName))
    return {
      name: effectiveName,
      isManualOverride: [...rawNames].some((raw) => overrides[raw] != null),
      centroidLat: groupPhotos.reduce((sum, p) => sum + p.latitude, 0) / groupPhotos.length,
      centroidLon: groupPhotos.reduce((sum, p) => sum + p.longitude, 0) / groupPhotos.length,
      photos: groupPhotos
    }
  })
}

// Union-Find sencillo — mismo algoritmo y mismo umbral (2km) que mergeNearbyPlaces en
// SitiosScreen.kt, para que la web y la app Android agrupen los sitios de forma idéntica.
function mergeNearbyPlaces(places) {
  const parent = places.map((_, i) => i)
  function find(x) {
    let root = x
    while (parent[root] !== root) root = parent[root]
    let cur = x
    while (parent[cur] !== root) {
      const next = parent[cur]
      parent[cur] = root
      cur = next
    }
    return root
  }
  function union(a, b) {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent[ra] = rb
  }

  for (let i = 0; i < places.length; i++) {
    for (let j = i + 1; j < places.length; j++) {
      const distance = haversineMeters(
        places[i].centroidLat, places[i].centroidLon,
        places[j].centroidLat, places[j].centroidLon
      )
      if (distance <= MERGE_DISTANCE_METERS) union(i, j)
    }
  }

  const groups = new Map()
  places.forEach((_, i) => {
    const root = find(i)
    if (!groups.has(root)) groups.set(root, [])
    groups.get(root).push(places[i])
  })

  return Array.from(groups.values()).map((members) => {
    // Un nombre puesto a mano (en la app Android) tiene prioridad sobre el recuento de
    // fotos — solo si ningún miembro del grupo fusionado tiene nombre manual se decide por
    // quién tiene más fotos.
    const overridden = members.filter((m) => m.isManualOverride)
    const pool = overridden.length > 0 ? overridden : members
    const dominant = pool.reduce((best, m) => (m.photos.length > best.photos.length ? m : best))
    const photos = members.flatMap((m) => m.photos)
    return {
      name: dominant.name,
      coverPhoto: representativePhoto(dominant.photos),
      photos,
      photoCount: photos.length,
      country: dominantCountry(photos)
    }
  })
}

const UNKNOWN_COUNTRY = 'Otros'

// País dominante entre las fotos de un sitio — el más frecuente, no simplemente el de la
// primera foto (mismo criterio que dominantCountry en SitiosScreen.kt/Android).
function dominantCountry(photos) {
  const counts = new Map()
  for (const photo of photos) {
    if (!photo.country) continue
    counts.set(photo.country, (counts.get(photo.country) || 0) + 1)
  }
  let best = null
  let bestCount = 0
  for (const [country, count] of counts) {
    if (count > bestCount) {
      best = country
      bestCount = count
    }
  }
  return best || UNKNOWN_COUNTRY
}

// Corrección: agrupados por país, alfabético — "Otros" (sitios sin país geocodificado
// todavía) siempre al final. Dentro de cada país, alfabético por nombre de sitio (antes:
// por fecha de la foto más reciente, ya no aplica al pedirse un orden explícito).
export function groupIntoSitios(photos, overrides) {
  const sitios = mergeNearbyPlaces(buildNamedPlaces(photos, overrides))
  return sitios.sort((a, b) => {
    if (a.country === UNKNOWN_COUNTRY && b.country !== UNKNOWN_COUNTRY) return 1
    if (b.country === UNKNOWN_COUNTRY && a.country !== UNKNOWN_COUNTRY) return -1
    const countryCompare = a.country.localeCompare(b.country)
    if (countryCompare !== 0) return countryCompare
    return a.name.localeCompare(b.name)
  })
}

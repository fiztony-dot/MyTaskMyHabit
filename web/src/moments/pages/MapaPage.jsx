import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import { useAuth } from '../sesion'
import { api } from '../api'
import Header from '../components/Header'

// Icono propio (círculo ámbar) en vez del pin azul por defecto de Leaflet — más acorde al
// lenguaje visual de la app y más ligero que cargar los PNG de marcador que trae Leaflet.
const markerIcon = L.divIcon({
  className: 'map-marker-dot',
  iconSize: [14, 14]
})

export default function MapaPage() {
  const { callApi } = useAuth()
  const navigate = useNavigate()
  const mapContainerRef = useRef(null)
  const mapRef = useRef(null)
  const [photos, setPhotos] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    callApi((token) => api.locations(token))
      .then((data) => {
        if (cancelled) return
        // /library/locations devuelve toda foto ya "comprobada" de GPS (gps_checked_at no
        // nulo), no solo las que de verdad tienen coordenadas — una foto comprobada sin
        // GPS en el EXIF llega con latitude/longitude a null, así que hace falta filtrar
        // aquí antes de dárselas a Leaflet (un marcador con coordenada nula rompe la
        // proyección de todo el cluster al añadirlo al mapa).
        const withCoords = data.photos.filter((p) => p.latitude != null && p.longitude != null)
        setPhotos(withCoords)
      })
      .catch((err) => !cancelled && setError(err.message || 'No se pudo cargar el mapa'))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const hasPhotos = photos != null && photos.length > 0

  // Se crea el mapa (y se destruye al desmontar) una sola vez que las fotos ya han
  // llegado y hay al menos una con coordenadas — Leaflet necesita el contenedor ya
  // presente en el DOM con tamaño real, así que solo se monta cuando de verdad hace
  // falta mostrar algo.
  useEffect(() => {
    if (!hasPhotos || !mapContainerRef.current) return undefined

    const map = L.map(mapContainerRef.current, { zoomControl: true })
    mapRef.current = map
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 19
    }).addTo(map)

    // La vista (centro/zoom) tiene que quedar fijada ANTES de añadir cualquier capa que
    // necesite proyectar coordenadas — si se añade el cluster primero, Leaflet intenta
    // proyectar sobre un centro todavía nulo y lanza "Cannot read properties of null
    // (reading 'lat')". fitBounds fija la vista al instante, a diferencia de addLayer.
    const bounds = L.latLngBounds(photos.map((photo) => [photo.latitude, photo.longitude]))
    map.fitBounds(bounds.pad(0.2))

    const clusterGroup = L.markerClusterGroup({ maxClusterRadius: 50 })
    photos.forEach((photo) => {
      const marker = L.marker([photo.latitude, photo.longitude], { icon: markerIcon })
      marker.on('click', () => navigate('/moments/foto/0', { state: { photos: [photo] } }))
      clusterGroup.addLayer(marker)
    })
    map.addLayer(clusterGroup)

    return () => map.remove()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasPhotos])

  return (
    <div className="page map-page">
      <Header title="Mapa" />
      {error && <p className="login-error" style={{ margin: '12px 20px' }}>{error}</p>}
      {!error && photos == null && <p className="muted-message">Cargando…</p>}
      {!error && photos != null && photos.length === 0 && (
        <p className="muted-message">Todavía no hay fotos con ubicación.</p>
      )}
      {!error && hasPhotos && <div ref={mapContainerRef} className="map-container" />}
    </div>
  )
}

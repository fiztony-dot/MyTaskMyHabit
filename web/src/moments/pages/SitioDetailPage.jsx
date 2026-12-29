import { useEffect, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Header from '../components/Header'
import PhotoGrid from '../components/PhotoGrid'
import { groupByDate } from '../utils/groupByDate'

export default function SitioDetailPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const sitio = location.state?.sitio

  // Los sitios se calculan en el cliente (fusión por proximidad, sin id propio del
  // backend) — recargar esta ruta sin haber pasado por /sitios antes no tiene datos que
  // mostrar, así que vuelve a la lista en vez de romperse (mismo criterio que
  // PhotoViewerPage con location.state.photos).
  useEffect(() => {
    if (!sitio) navigate('/moments/sitios', { replace: true })
  }, [sitio, navigate])

  const groups = useMemo(() => (sitio ? groupByDate(sitio.photos) : []), [sitio])

  if (!sitio) return null

  function openPhoto(index) {
    navigate(`/moments/foto/${index}`, { state: { photos: sitio.photos } })
  }

  return (
    <div className="page">
      <Header title={sitio.name} onBack={() => navigate('/moments/sitios')} />

      {groups.map((group) => (
        <section key={group.key} className="date-group">
          <h2 className="date-heading">{group.label}</h2>
          <PhotoGrid photos={group.photos} onOpen={(photo) => openPhoto(sitio.photos.indexOf(photo))} />
        </section>
      ))}
    </div>
  )
}

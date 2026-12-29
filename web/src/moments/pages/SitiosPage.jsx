import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../sesion'
import { api } from '../api'
import Header from '../components/Header'
import { groupIntoSitios } from '../utils/groupSitios'

export default function SitiosPage() {
  const { callApi } = useAuth()
  const navigate = useNavigate()

  const [photos, setPhotos] = useState([])
  const [overrides, setOverrides] = useState({})
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError(null)
    Promise.all([callApi((token) => api.locations(token)), callApi((token) => api.placesOverrides(token))])
      .then(([locationsData, overridesData]) => {
        if (cancelled) return
        setPhotos(locationsData.photos)
        setOverrides(overridesData)
      })
      .catch((err) => !cancelled && setError(err.message || 'No se pudieron cargar los sitios'))
      .finally(() => !cancelled && setIsLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const sitios = useMemo(() => groupIntoSitios(photos, overrides), [photos, overrides])

  // Agrupados por país conservando el orden ya establecido por groupIntoSitios (país
  // alfabético con "Otros" al final, sitios alfabéticos dentro).
  const sitiosByCountry = useMemo(() => {
    const map = new Map()
    for (const sitio of sitios) {
      if (!map.has(sitio.country)) map.set(sitio.country, [])
      map.get(sitio.country).push(sitio)
    }
    return Array.from(map.entries())
  }, [sitios])

  // Mejora: países colapsables — por defecto solo el primero (el que corresponda tras la
  // ordenación de groupIntoSitios) empieza expandido, el resto arrancan contraídos. Se
  // recalcula si cambia la lista de países (p.ej. tras un renombrado que mueva un sitio de
  // país) en vez de arrastrar un Set de nombres ya obsoleto.
  const [expandedCountries, setExpandedCountries] = useState(null)
  const countryKeys = sitiosByCountry.map(([country]) => country).join('|')
  useEffect(() => {
    setExpandedCountries(new Set(sitiosByCountry.slice(0, 1).map(([country]) => country)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countryKeys])

  function toggleCountry(country) {
    setExpandedCountries((prev) => {
      const next = new Set(prev)
      if (next.has(country)) next.delete(country)
      else next.add(country)
      return next
    })
  }

  // Corrección: expandir/contraer todos los países a la vez — antes había que tocar cada
  // cabecera de país una a una. Se basa en si TODOS ya están expandidos (no solo alguno)
  // para decidir la próxima acción, así el botón siempre hace lo contrario de lo visible.
  const allExpanded = sitiosByCountry.length > 0 && expandedCountries?.size === sitiosByCountry.length
  function toggleAllCountries() {
    setExpandedCountries(allExpanded ? new Set() : new Set(sitiosByCountry.map(([country]) => country)))
  }

  function openSitio(index) {
    navigate(`/moments/sitios/${index}`, { state: { sitio: sitios[index] } })
  }

  return (
    <div className="page">
      <Header title="Sitios" />

      {error && <p className="login-error" style={{ margin: '12px 20px' }}>{error}</p>}

      {isLoading ? (
        <p className="muted-message">Cargando…</p>
      ) : sitios.length === 0 ? (
        <p className="muted-message">Todavía no hay fotos con ubicación.</p>
      ) : (
        <>
          <div className="sitios-toolbar">
            <button type="button" className="btn-icon" onClick={toggleAllCountries}>
              {allExpanded ? 'Contraer todo' : 'Expandir todo'}
            </button>
          </div>
          {sitiosByCountry.map(([country, countrySitios]) => {
          const isExpanded = expandedCountries?.has(country) ?? false
          return (
            <section key={country} className="date-group">
              <button
                type="button"
                className="country-heading"
                onClick={() => toggleCountry(country)}
                aria-expanded={isExpanded}
              >
                {country}
                <span className={`country-heading-chevron${isExpanded ? ' expanded' : ''}`} aria-hidden="true">
                  ▾
                </span>
              </button>
              <div className={`country-body${isExpanded ? ' expanded' : ''}`}>
                <div>
                  <div className="album-grid">
                    {countrySitios.map((sitio) => (
                      <button
                        key={`${sitio.name}-${sitios.indexOf(sitio)}`}
                        type="button"
                        className="album-card"
                        onClick={() => openSitio(sitios.indexOf(sitio))}
                      >
                        {sitio.coverPhoto ? (
                          <img src={sitio.coverPhoto.thumbnailUrl} alt="" loading="lazy" />
                        ) : (
                          <div className="album-card-placeholder" />
                        )}
                        <div className="album-card-overlay">
                          <span className="album-card-name">{sitio.name}</span>
                          <span className="album-card-meta">
                            {sitio.photoCount} foto{sitio.photoCount === 1 ? '' : 's'}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )
          })}
        </>
      )}
    </div>
  )
}

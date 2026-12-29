import { useCallback, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import Rail from '../components/layout/Rail'
import CabeceraModulo from '../components/layout/CabeceraModulo'
import { AuthProvider, useAuth } from '../moments/sesion'
import Acceso from '../moments/components/Acceso'
import Pase from '../moments/components/Pase'
import AlbumsPage from '../moments/pages/AlbumsPage'
import AlbumDetailPage from '../moments/pages/AlbumDetailPage'
import GalleryPage from '../moments/pages/GalleryPage'
import SitiosPage from '../moments/pages/SitiosPage'
import SitioDetailPage from '../moments/pages/SitioDetailPage'
import PersonasPage from '../moments/pages/PersonasPage'
import PersonaDetailPage from '../moments/pages/PersonaDetailPage'
import PersonGroupReviewPage from '../moments/pages/PersonGroupReviewPage'
import OrphansPage from '../moments/pages/OrphansPage'
import UnassignedPhotosPage from '../moments/pages/UnassignedPhotosPage'
import RecuerdosPage from '../moments/pages/RecuerdosPage'
import MapaPage from '../moments/pages/MapaPage'
import SearchPage from '../moments/pages/SearchPage'
import PhotoViewerPage from '../moments/pages/PhotoViewerPage'
import CollectionsPage from '../moments/pages/CollectionsPage'

const PESTANAS = [['albumes', 'Álbumes'], ['biblioteca', 'Biblioteca'], ['sitios', 'Sitios'], ['personas', 'Personas'], ['recuerdos', 'Recuerdos'], ['mapa', 'Mapa']]

function Modulo() {
  const { isAuthenticated, session, logout } = useAuth()
  const [pase, setPase] = useState(false)
  // Abrir una foto desde Inicio no pasa por elegir colección
  const enFoto = useLocation().pathname.startsWith('/moments/foto/')
  const cerrarPase = useCallback(() => setPase(false), [])
  const colecciones = session?.collections ?? []
  const coleccion = colecciones.length > 1 ? colecciones.find((c) => c.id === session.activeCollectionId)?.name : undefined

  return (
    <AppLayout
      rail={<Rail />}
      sidebarCollapsed
      cabecera={(
        <CabeceraModulo modulo="moments" subtitulo={coleccion ? `Colección: ${coleccion}` : undefined}>
          {isAuthenticated && (
            <>
              <nav className="mm-pestanas" aria-label="Secciones de MyMoments">
                {PESTANAS.map(([ruta, nombre]) => <NavLink key={ruta} to={`/moments/${ruta}`}>{nombre}</NavLink>)}
              </nav>
              <Link className="cm-boton" to="/moments/buscar" title="Buscar" aria-label="Buscar"><span className="material-icons" aria-hidden="true">search</span></Link>
              <button type="button" className="cm-boton" onClick={() => setPase(true)} title="Pase de destacadas" aria-label="Pase de destacadas"><span className="material-icons" aria-hidden="true">slideshow</span></button>
              {colecciones.length > 1 && (
                <Link className="cm-boton" to="/moments/colecciones" title="Cambiar de colección" aria-label="Cambiar de colección"><span className="material-icons" aria-hidden="true">swap_horiz</span></Link>
              )}
              <button type="button" className="cm-boton" onClick={logout} title="Salir de MyMoments" aria-label="Salir de MyMoments"><span className="material-icons" aria-hidden="true">no_accounts</span></button>
            </>
          )}
        </CabeceraModulo>
      )}
    >
      <main className="mm-raiz">
        {!isAuthenticated ? <Acceso /> : session.porElegir && !enFoto ? <CollectionsPage /> : (
          <Routes key={session.activeCollectionId}>
            <Route index element={<Navigate to="/moments/albumes" replace />} />
            <Route path="albumes" element={<div className="mm-hoja"><AlbumsPage /></div>} />
            <Route path="albumes/:albumId" element={<div className="mm-hoja"><AlbumDetailPage /></div>} />
            <Route path="biblioteca" element={<div className="mm-hoja"><GalleryPage /></div>} />
            <Route path="sitios" element={<div className="mm-hoja"><SitiosPage /></div>} />
            <Route path="sitios/:index" element={<div className="mm-hoja"><SitioDetailPage /></div>} />
            <Route path="personas" element={<div className="mm-hoja"><PersonasPage /></div>} />
            <Route path="personas/huerfanas" element={<div className="mm-hoja"><OrphansPage /></div>} />
            <Route path="personas/sin-identificar" element={<div className="mm-hoja"><UnassignedPhotosPage /></div>} />
            <Route path="personas/:id" element={<div className="mm-hoja"><PersonaDetailPage /></div>} />
            <Route path="personas/:id/revisar" element={<div className="mm-hoja"><PersonGroupReviewPage /></div>} />
            <Route path="recuerdos" element={<div className="mm-hoja"><RecuerdosPage /></div>} />
            <Route path="mapa" element={<MapaPage />} />
            <Route path="buscar" element={<div className="mm-hoja"><SearchPage /></div>} />
            <Route path="foto/:index" element={<PhotoViewerPage />} />
            <Route path="colecciones" element={<CollectionsPage />} />
            <Route path="*" element={<Navigate to="/moments/albumes" replace />} />
          </Routes>
        )}
        {pase && isAuthenticated && <Pase onCerrar={cerrarPase} />}
      </main>
    </AppLayout>
  )
}

export default function MyMoments() {
  return (
    <AuthProvider>
      <Modulo />
    </AuthProvider>
  )
}

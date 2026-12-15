import { useNavigate, useLocation } from 'react-router-dom'
import { useTheme } from '../../context/ThemeContext'
import SidebarItem from './SidebarItem'
import '../../styles/layout.css'

const THEME_ICON  = { auto: 'contrast', light: 'light_mode', dark: 'dark_mode' }
const THEME_LABEL = { auto: 'Tema automático', light: 'Tema claro', dark: 'Tema oscuro' }

export default function SidebarMyTravel({
  etiquetas,
  etiquetasFiltro,
  onToggleEtiqueta,
  onLogout,
  nPaises,
  nCiudades,
  onCollapseMenu,
  iconOnly,         // boolean — modo solo-iconos (56px)
  onExpand,         // callback para salir del modo icon-only
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const { pref, cyclePref } = useTheme()

  const esPaises   = location.pathname === '/travel' || location.pathname === '/travel/'
  const esCiudades = location.pathname.startsWith('/travel/ciudades')

  if (iconOnly) {
    return (
      <div className="travel-sidebar-icononly">
        {/* Logo comprimido / expand */}
        <div className="travel-sidebar-icononly-header">
          <button
            className="travel-sidebar-icononly-expand"
            onClick={onExpand}
            aria-label="Expandir menú"
            title="Expandir menú"
          >
            <span className="material-icons" aria-hidden="true">menu</span>
          </button>
        </div>

        {/* Países */}
        <button
          className={`travel-sidebar-icononly-btn${esPaises ? ' activo' : ''}`}
          onClick={() => navigate('/travel')}
          aria-label={`Países${nPaises > 0 ? ` (${nPaises})` : ''}`}
          title={`Países${nPaises > 0 ? ` · ${nPaises}` : ''}`}
        >
          <span className="material-icons" aria-hidden="true">flag</span>
          {nPaises > 0 && <span className="travel-sidebar-icononly-badge">{nPaises > 99 ? '99+' : nPaises}</span>}
        </button>

        {/* Ciudades */}
        <button
          className={`travel-sidebar-icononly-btn${esCiudades ? ' activo' : ''}`}
          onClick={() => navigate('/travel/ciudades')}
          aria-label={`Ciudades${nCiudades > 0 ? ` (${nCiudades})` : ''}`}
          title={`Ciudades${nCiudades > 0 ? ` · ${nCiudades}` : ''}`}
        >
          <span className="material-icons" aria-hidden="true">location_city</span>
          {nCiudades > 0 && <span className="travel-sidebar-icononly-badge">{nCiudades > 99 ? '99+' : nCiudades}</span>}
        </button>
      </div>
    )
  }

  return (
    <>
      {/* ── Cabecera ── */}
      <div className="sidebar-header travel-sidebar-header">
        <span className="sidebar-logo">MyTravel</span>
        {onCollapseMenu && (
          <button
            className="travel-sidebar-collapse-btn"
            onClick={onCollapseMenu}
            aria-label="Plegar menú"
            title="Plegar menú"
          >
            <span className="material-icons" aria-hidden="true">menu_open</span>
          </button>
        )}
      </div>

      {/* ── Vistas ── */}
      <div className="sidebar-section">
        <p className="sidebar-section-title">Vistas</p>
        <SidebarItem
          icono="flag"
          label="Países"
          activo={esPaises}
          badge={nPaises > 0 ? nPaises : undefined}
          onClick={() => navigate('/travel')}
        />
        <SidebarItem
          icono="location_city"
          label="Ciudades"
          activo={esCiudades}
          badge={nCiudades > 0 ? nCiudades : undefined}
          onClick={() => navigate('/travel/ciudades')}
        />
      </div>

      {/* ── Etiquetas ── */}
      {etiquetas.length > 0 && (
        <div className="sidebar-section">
          <p className="sidebar-section-title">Etiquetas</p>
          <SidebarItem
            icono="label_off"
            label="Todas"
            activo={etiquetasFiltro.size === 0}
            onClick={() => onToggleEtiqueta(null)}
          />
          {etiquetas.map(({ etiqueta, count }) => (
            <SidebarItem
              key={etiqueta}
              icono="label"
              label={etiqueta}
              badge={count}
              activo={etiquetasFiltro.has(etiqueta)}
              onClick={() => onToggleEtiqueta(etiqueta)}
            />
          ))}
        </div>
      )}

      {/* ── Controles globales (solo visibles en móvil) ── */}
      <div className="sidebar-mobile-global">
        <button
          className="sidebar-mobile-global-btn"
          onClick={cyclePref}
          aria-label={THEME_LABEL[pref]}
          title={THEME_LABEL[pref]}
        >
          <span className="material-icons" aria-hidden="true">{THEME_ICON[pref]}</span>
          Tema
        </button>
        <button
          className="sidebar-mobile-global-btn"
          onClick={() => navigate('/cambiar-password')}
          aria-label="Cambiar contraseña"
          title="Cambiar contraseña"
        >
          <span className="material-icons" aria-hidden="true">lock_reset</span>
          Contraseña
        </button>
        <button
          className="sidebar-mobile-global-btn"
          onClick={onLogout}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
        >
          <span className="material-icons" aria-hidden="true">exit_to_app</span>
          Salir
        </button>
      </div>
    </>
  )
}

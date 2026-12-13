import { useNavigate, useLocation } from 'react-router-dom'
import { useTheme } from '../../context/ThemeContext'
import SidebarItem from './SidebarItem'
import '../../styles/layout.css'

const THEME_ICON  = { auto: 'contrast', light: 'light_mode', dark: 'dark_mode' }
const THEME_LABEL = { auto: 'Tema automático', light: 'Tema claro', dark: 'Tema oscuro' }

export default function SidebarMyTravel({
  etiquetas,          // [{ etiqueta, count }]
  etiquetasFiltro,    // Set<string>
  onToggleEtiqueta,
  onLogout,
  nPaises,            // número de países visitados
  nCiudades,          // número de ciudades
  onCollapseMenu,     // callback para plegar el sidebar en desktop
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const { pref, cyclePref } = useTheme()

  const esPaises  = location.pathname === '/travel' || location.pathname === '/travel/'
  const esCiudades = location.pathname.startsWith('/travel/ciudades')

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

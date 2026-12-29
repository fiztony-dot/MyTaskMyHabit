import { useNavigate } from 'react-router-dom'
import { useTheme } from '../../context/ThemeContext'
import { moduloPorClave } from '../layout/modulos'
import '../../styles/layout.css'

const THEME_ICON = { auto: 'contrast', light: 'light_mode', dark: 'dark_mode' }

/** Menú de la app en móvil; en escritorio estos controles están en la barra lateral. */
export default function SidebarEjercicio({ onLogout, titulo = moduloPorClave('ejercicio').nombre }) {
  const navigate = useNavigate()
  const { pref, cyclePref } = useTheme()

  return (
    <>
      <div className="sidebar-header"><span className="sidebar-logo">{titulo}</span></div>
      <div className="sidebar-mobile-global">
        <button className="sidebar-mobile-global-btn" onClick={cyclePref} aria-label="Cambiar tema">
          <span className="material-icons" aria-hidden="true">{THEME_ICON[pref]}</span>Tema
        </button>
        <button className="sidebar-mobile-global-btn" onClick={() => navigate('/cambiar-password')}>
          <span className="material-icons" aria-hidden="true">lock_reset</span>Contraseña
        </button>
        <button className="sidebar-mobile-global-btn" onClick={onLogout}>
          <span className="material-icons" aria-hidden="true">exit_to_app</span>Salir
        </button>
      </div>
    </>
  )
}

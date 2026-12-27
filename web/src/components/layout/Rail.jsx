import { useNavigate, useLocation } from 'react-router-dom'
import { useTheme } from '../../context/ThemeContext'
import { useAuth } from '../../hooks/useAuth'
import '../../styles/rail.css'

const THEME_ICON  = { auto: 'contrast', light: 'light_mode', dark: 'dark_mode' }
const THEME_LABEL = { auto: 'Tema automático', light: 'Tema claro', dark: 'Tema oscuro' }

export default function Rail({ onMenuOpen }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { pref, cyclePref } = useTheme()
  const { logout } = useAuth()

  const isTravel = location.pathname.startsWith('/travel')
  const esHabitos = location.pathname.startsWith('/habitos')
  const esEjercicio = location.pathname.startsWith('/ejercicio')
  const appActiva = isTravel ? 'travel' : esHabitos ? 'habitos' : esEjercicio ? 'ejercicio' : 'task'

  function switchApp(app) {
    try { localStorage.setItem('mtmh_app', app) } catch {}
    navigate({ task: '/tareas', travel: '/travel', habitos: '/habitos', ejercicio: '/ejercicio' }[app])
  }

  return (
    <nav className="app-rail" aria-label="Selector de aplicación">
      {/* ── Apps ── */}
      <div className="rail-apps">
        <button
          className={`rail-app-btn${appActiva === 'task' ? ' activo' : ''}`}
          onClick={() => switchApp('task')}
          aria-label="MyTask"
          aria-current={appActiva === 'task' ? 'true' : undefined}
          title="MyTask — Tareas"
        >
          <span className="material-icons" aria-hidden="true">checklist</span>
          <span className="rail-app-label">Task</span>
        </button>

        <button
          className={`rail-app-btn${appActiva === 'travel' ? ' activo' : ''}`}
          onClick={() => switchApp('travel')}
          aria-label="MyTravel"
          aria-current={appActiva === 'travel' ? 'true' : undefined}
          title="MyTravel — Mis lugares"
        >
          <span className="material-icons" aria-hidden="true">public</span>
          <span className="rail-app-label">Travel</span>
        </button>

        <button
          className={`rail-app-btn${appActiva === 'habitos' ? ' activo' : ''}`}
          onClick={() => switchApp('habitos')}
          aria-label="MyHabit"
          aria-current={appActiva === 'habitos' ? 'true' : undefined}
          title="MyHabit — Hábitos"
        >
          <span className="material-icons" aria-hidden="true">repeat</span>
          <span className="rail-app-label">Habit</span>
        </button>

        <button
          className={`rail-app-btn rail-app-btn--largo${appActiva === 'ejercicio' ? ' activo' : ''}`}
          onClick={() => switchApp('ejercicio')}
          aria-label="Ejercicio"
          aria-current={appActiva === 'ejercicio' ? 'true' : undefined}
          title="Ejercicio — Entrenamientos"
        >
          <span className="material-icons" aria-hidden="true">fitness_center</span>
          <span className="rail-app-label">Ejercicio</span>
        </button>
      </div>

      {/* ── Menú (solo móvil, en la barra inferior) ── */}
      <button
        className="rail-menu-btn"
        onClick={onMenuOpen}
        aria-label="Abrir menú"
      >
        <span className="material-icons" aria-hidden="true">menu</span>
        <span className="rail-app-label">Menú</span>
      </button>

      {/* ── Controles globales (solo escritorio) ── */}
      <div className="rail-global" aria-label="Controles globales">
        <button
          className="rail-global-btn"
          onClick={cyclePref}
          aria-label={THEME_LABEL[pref]}
          title={THEME_LABEL[pref]}
        >
          <span className="material-icons" aria-hidden="true">{THEME_ICON[pref]}</span>
        </button>
        <button
          className="rail-global-btn"
          onClick={() => navigate('/cambiar-password')}
          aria-label="Cambiar contraseña"
          title="Cambiar contraseña"
        >
          <span className="material-icons" aria-hidden="true">lock_reset</span>
        </button>
        <button
          className="rail-global-btn"
          onClick={logout}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
        >
          <span className="material-icons" aria-hidden="true">exit_to_app</span>
        </button>
      </div>
    </nav>
  )
}

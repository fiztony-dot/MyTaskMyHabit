import { useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useTheme } from '../../context/ThemeContext'
import { useAuth } from '../../hooks/useAuth'
import Icono from './Icono'
import { MODULOS } from './modulos'
import '../../styles/marco.css'
import '../../styles/rail.css'

const THEME_ICON  = { auto: 'temaAuto', light: 'temaClaro', dark: 'temaOscuro' }
const THEME_LABEL = { auto: 'Tema automático', light: 'Tema claro', dark: 'Tema oscuro' }

// Cada página monta su barra: con teclado, el foco vuelve al módulo que se acaba de abrir
let enfocarActivo = false

export default function Rail({ onMenuOpen }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { pref, cyclePref } = useTheme()
  const { logout } = useAuth()

  // Lo que no es Viajes, Hábitos ni Ejercicio cuelga de Tareas
  const activo = MODULOS.slice(1).find((m) => location.pathname.startsWith(m.ruta)) ?? MODULOS[0]

  const botonActivo = useRef(null)
  useEffect(() => {
    if (!enfocarActivo) return
    enfocarActivo = false
    botonActivo.current?.focus()
  }, [activo])

  function switchApp(m, conTeclado) {
    enfocarActivo = conTeclado && m !== activo
    try { localStorage.setItem('mtmh_app', m.app) } catch {}
    navigate(m.ruta)
  }

  return (
    <nav className="app-rail" aria-label="Módulos">
      {/* ── Módulos ── */}
      <div className="rail-apps">
        {MODULOS.map((m) => (
          <button
            key={m.clave}
            className={`rail-app-btn${activo === m ? ' activo' : ''}`}
            ref={activo === m ? botonActivo : undefined}
            onClick={(e) => switchApp(m, e.detail === 0)}
            aria-current={activo === m ? 'page' : undefined}
          >
            <Icono nombre={m.clave} tam={30} />
            <span className="rail-app-label">{m.nombre}</span>
          </button>
        ))}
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
      <div className="rail-global" role="group" aria-label="Controles globales">
        <button className="rail-global-btn" onClick={cyclePref} aria-label={THEME_LABEL[pref]} title="Tema">
          <Icono nombre={THEME_ICON[pref]} />
        </button>
        <button className="rail-global-btn" onClick={() => navigate('/cambiar-password')} aria-label="Cambiar contraseña" title="Cambiar contraseña">
          <Icono nombre="contrasena" />
        </button>
        <button className="rail-global-btn" onClick={logout} aria-label="Cerrar sesión" title="Salir">
          <Icono nombre="salir" />
        </button>
      </div>
    </nav>
  )
}

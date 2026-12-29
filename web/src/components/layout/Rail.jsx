import { useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import Icono from './Icono'
import logo from '../../assets/logo-menu.webp'
import PanelTema from './PanelTema'
import { MODULOS, moduloDeRuta, moduloPorClave } from './modulos'
import '../../styles/marco.css'
import '../../styles/rail.css'

// Cada página monta su barra: con teclado, el foco vuelve al módulo que se acaba de abrir
let enfocarActivo = false

export default function Rail({ onMenuOpen }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { logout, user } = useAuth()
  const modulos = MODULOS.filter((m) => !m.privado || user?.[m.clave])

  // Lo que no es de ningún módulo (cambiar contraseña) cuelga de Tareas
  const activo = moduloDeRuta(location.pathname) ?? moduloPorClave('tareas')

  const botonActivo = useRef(null)
  useEffect(() => {
    if (!enfocarActivo) return
    enfocarActivo = false
    botonActivo.current?.focus()
  }, [activo])

  function switchApp(m, conTeclado) {
    enfocarActivo = conTeclado && m !== activo
    // Inicio no se recuerda: en el móvil no existe
    if (!m.soloEscritorio) try { localStorage.setItem('mtmh_app', m.app) } catch {}
    navigate(m.ruta)
  }

  return (
    <nav className="app-rail" aria-label="Módulos">
      <button className="rail-logo" onClick={() => navigate('/')} aria-label="Ir al inicio" title="Inicio">
        <img src={logo} alt="" width="68" height="68" />
      </button>

      {/* ── Módulos ── */}
      <div className="rail-apps">
        {modulos.map((m) => (
          <button
            key={m.clave}
            className={`rail-app-btn${activo === m ? ' activo' : ''}${m.soloEscritorio ? ' rail-escritorio' : ''}`}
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
        <PanelTema />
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

import { useNavigate } from 'react-router-dom'
import { useTheme } from '../../context/ThemeContext'
import SidebarItem from '../layout/SidebarItem'
import '../../styles/layout.css'

const THEME_ICON = { auto: 'contrast', light: 'light_mode', dark: 'dark_mode' }

export default function SidebarHabitos({ categorias, categoria, filtro, habitos, onCategoria, onFiltro, onLogout }) {
  const navigate = useNavigate()
  const { pref, cyclePref } = useTheme()
  const filtros = [
    ['todos', 'apps', 'Todos', habitos.length],
    ['activos', 'play_circle', 'Activos', habitos.filter((d) => !d.habito.pausado).length],
    ['pausa', 'pause_circle', 'En pausa', habitos.filter((d) => d.habito.pausado).length],
    ['criticos', 'warning', 'Críticos', habitos.filter((d) => d.critico).length],
  ]

  return (
    <>
      <div className="sidebar-header"><span className="sidebar-logo">MyHabit</span></div>
      <div className="sidebar-section">
        <p className="sidebar-section-title">Estado</p>
        {filtros.map(([clave, icono, texto, n]) => (
          <SidebarItem key={clave} icono={icono} label={texto} badge={n} activo={filtro === clave} onClick={() => onFiltro(clave)} />
        ))}
      </div>
      <div className="sidebar-section">
        <p className="sidebar-section-title">Categorías</p>
        <SidebarItem icono="category" label="Todas" activo={categoria == null} onClick={() => onCategoria(null)} />
        {categorias.map((c) => (
          <SidebarItem
            key={c.id} icono="label" label={c.nombre} activo={categoria === c.id} onClick={() => onCategoria(c.id)}
            badge={habitos.filter((d) => d.habito.categoria_id === c.id).length}
          />
        ))}
      </div>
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

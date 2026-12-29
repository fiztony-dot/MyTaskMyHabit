import { useNavigate } from 'react-router-dom'
import SidebarItem from './SidebarItem'
import { moduloPorClave } from './modulos'
import SidebarSeccion from './SidebarSeccion'
import { getIconColor } from '../../lib/iconColors'
import { usePushNotifications } from '../../hooks/usePushNotifications'
import { useTheme } from '../../context/ThemeContext'
import '../../styles/layout.css'

const TIEMPO_ITEMS = [
  { key: 'vencidas', label: 'Vencidas',    icono: 'warning'    },
  { key: 'hoy',      label: 'Hoy',         icono: 'today'      },
  { key: 'semana',   label: 'Esta semana', icono: 'date_range' },
  { key: 'resto',    label: 'Resto',       icono: 'schedule'   },
  { key: 'todas',    label: 'Todas',       icono: 'list'       },
]

const THEME_ICON  = { auto: 'contrast', light: 'light_mode', dark: 'dark_mode' }
const THEME_LABEL = { auto: 'Tema automático', light: 'Tema claro', dark: 'Tema oscuro' }

export default function Sidebar({
  modo,
  tiempos,
  categorias,
  contadores,
  categoriasLista,
  realtimeConectado,
  mostrarLimpiar,
  onBandeja,
  onCompletadas,
  onToggleTiempo,
  onToggleCategoria,
  onLimpiar,
  onLogout,
}) {
  const navigate = useNavigate()
  const { pref, cyclePref } = useTheme()
  const hayBandeja = contadores.bandeja > 0
  const catActivas = categoriasLista.filter((c) => c.activa !== false)
  const {
    soportado, permiso, suscrito, cargando: pushCargando,
    suscribir, desuscribir,
    enviarPrueba, mensajePrueba, cargandoPrueba,
  } = usePushNotifications()

  const permisoDenegado = permiso === 'denied'

  return (
    <>
      {/* ── Cabecera ── */}
      <div className="sidebar-header">
        <span className="sidebar-logo">{moduloPorClave('tareas').nombre}</span>
        <span
          className="sidebar-realtime"
          style={{ background: realtimeConectado ? 'var(--estado-ok)' : 'var(--estado-off)' }}
          title={realtimeConectado ? 'Realtime activo' : 'Sin Realtime'}
          aria-hidden="true"
        />
        {soportado && !permisoDenegado && (
          <button
            className="sidebar-logout-btn"
            onClick={suscrito ? desuscribir : suscribir}
            disabled={pushCargando}
            aria-label={suscrito ? 'Desactivar notificaciones push' : 'Activar notificaciones push'}
            title={suscrito ? 'Notificaciones activas — pulsa para desactivar' : 'Activar notificaciones push'}
            style={suscrito ? { color: 'var(--color-primary)' } : undefined}
          >
            <span className="material-icons">
              {suscrito ? 'notifications_active' : 'notifications_none'}
            </span>
          </button>
        )}
      </div>

      {/* ── Bandeja de entrada ── */}
      <SidebarSeccion titulo="Bandeja">
        <SidebarItem
          icono="inbox"
          label="Bandeja de entrada"
          badge={contadores.bandeja || 0}
          badgeAlerta={hayBandeja}
          activo={modo === 'bandeja'}
          onClick={onBandeja}
        />
      </SidebarSeccion>

      {/* ── Por tiempo ── */}
      <SidebarSeccion titulo="Por tiempo">
        {TIEMPO_ITEMS.map((item) => (
          <SidebarItem
            key={item.key}
            icono={item.icono}
            label={item.label}
            badge={item.key !== 'todas' ? (contadores[item.key] ?? 0) : undefined}
            activo={modo === 'tiempo' && tiempos.has(item.key)}
            onClick={() => onToggleTiempo(item.key)}
          />
        ))}
      </SidebarSeccion>

      {/* ── Por categoría ── */}
      <SidebarSeccion
        titulo="Categorías"
        colapsable={catActivas.length > 7}
        link="Gestionar"
        onLink={() => navigate('/categorias')}
      >
        {catActivas.length === 0 && (
          <p style={{ padding: '0.25rem 0.875rem', fontSize: '0.8125rem', color: 'var(--color-text-muted)', margin: 0 }}>
            Sin categorías
          </p>
        )}
        {catActivas.map((cat) => (
          <SidebarItem
            key={cat.id}
            icono={cat.icono || 'label'}
            label={cat.titulo}
            badge={contadores.cat[cat.id] ?? 0}
            activo={categorias.has(cat.id)}
            iconColor={getIconColor(cat.icono || 'label')}
            onClick={() => onToggleCategoria(cat.id)}
          />
        ))}
        {contadores.sinCat > 0 && (
          <SidebarItem
            icono="inbox"
            label="Sin categoría"
            badge={contadores.sinCat}
            activo={categorias.has(null)}
            iconColor="var(--color-text-muted)"
            onClick={() => onToggleCategoria(null)}
          />
        )}
      </SidebarSeccion>

      {/* ── Completadas ── */}
      <SidebarSeccion titulo="Archivo">
        <SidebarItem
          icono="done_all"
          label="Completadas"
          activo={modo === 'completadas'}
          onClick={onCompletadas}
        />
      </SidebarSeccion>

      {/* ── Notificaciones push ── */}
      <div className="sidebar-push-section">
        <p className="sidebar-push-label">Notificaciones</p>

        {!soportado ? (
          <p className="sidebar-push-text">No soportadas en este navegador.</p>
        ) : permisoDenegado ? (
          <p className="sidebar-push-text">
            <span className="material-icons" style={{ fontSize: '1rem', verticalAlign: 'middle', marginRight: '0.25rem' }}>lock</span>
            Permiso denegado. Haz clic en el candado de la barra de direcciones y permite las notificaciones.
          </p>
        ) : suscrito ? (
          <div className="sidebar-push-col">
            <span className="sidebar-push-active">
              <span className="material-icons">notifications_active</span>
              Activas
            </span>
            <button
              onClick={enviarPrueba}
              disabled={cargandoPrueba}
              className="sidebar-push-btn"
            >
              {cargandoPrueba ? 'Enviando…' : 'Enviar notificación de prueba'}
            </button>
            {mensajePrueba && (
              <p className={`sidebar-push-feedback ${mensajePrueba.includes('✓') ? 'sidebar-push-feedback--ok' : 'sidebar-push-feedback--err'}`}>
                {mensajePrueba}
              </p>
            )}
          </div>
        ) : (
          <button
            onClick={suscribir}
            disabled={pushCargando}
            className="sidebar-push-btn"
          >
            {pushCargando ? 'Activando…' : 'Activar notificaciones'}
          </button>
        )}
      </div>

      {/* ── Limpiar filtros ── */}
      {mostrarLimpiar && (
        <div className="sidebar-limpiar-wrap">
          <button className="sidebar-limpiar" onClick={onLimpiar}>
            <span className="material-icons">filter_alt_off</span>
            Limpiar filtros
          </button>
        </div>
      )}

      {/* ── Controles globales (solo visibles en móvil vía rail) ── */}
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

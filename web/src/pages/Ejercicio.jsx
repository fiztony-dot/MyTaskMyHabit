import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import Rail from '../components/layout/Rail'
import { coloresDe } from '../components/ejercicio/colores'
import MapaTendencias from '../components/ejercicio/MapaTendencias'
import PorEjercicio from '../components/ejercicio/PorEjercicio'
import Resumen from '../components/ejercicio/Resumen'
import SesionDetalle from '../components/ejercicio/SesionDetalle'
import SidebarEjercicio from '../components/ejercicio/SidebarEjercicio'
import { diaLargo } from '../lib/ejercicio/formato'
import { enRango, nombreActividad, ventana } from '../lib/ejercicio/calculo'
import { buscarSesion, destinoSesion, leerRango, RANGO_INICIAL } from '../lib/ejercicio/vista'
import { RANGOS } from '../lib/habitos/enlaces'
import { useAuth } from '../hooks/useAuth'
import { useEjercicio } from '../hooks/useEjercicio'
import '../styles/habitos.css'
import '../styles/ejercicio.css'

const PESTANAS = [['resumen', 'Resumen'], ['actividad', 'Por ejercicio'], ['mapa', 'Mapa y tendencias']]

export default function Ejercicio() {
  const { logout } = useAuth()
  const [paramsUrl, setParams] = useSearchParams()
  const { vista } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  // La pantalla de una sesión solo vale si se ha llegado desde este panel: tras recargar, no
  const [montaje] = useState(() => Math.random().toString(36).slice(2))
  const enSesion = vista === 'sesion' && location.state?.montaje === montaje
  // Su dirección va sin nada: la pestaña, el rango y el ejemplo del panel viajan en el estado
  const params = enSesion ? new URLSearchParams(location.state.busqueda) : paramsUrl
  const pestana = PESTANAS.find(([clave]) => clave === params.get('pestana'))?.[0] ?? 'resumen'
  const rango = leerRango(params)
  const ejemplo = params.get('ejemplo') === '1'
  // La actividad no va en la dirección: es un dato de salud y las direcciones quedan en historiales
  const [actividad, setActividad] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { sesiones, fcReposo, primera, fallo, cargando, hoy, actualizar } = useEjercicio(ejemplo)
  const colores = useMemo(() => coloresDe(sesiones), [sesiones])

  // La pestaña y el rango viajan en la dirección; lo que coincide con lo inicial no se escribe
  const cambiar = (clave, valor, inicial, opciones) => setParams((p) => {
    const q = new URLSearchParams(p)
    if (valor === inicial) q.delete(clave)
    else q.set(clave, valor)
    return q
  }, opciones)

  const hayDatos = !cargando && !fallo && (sesiones.length > 0 || fcReposo.length > 0)
  const sesion = enSesion ? buscarSesion(sesiones, location.state.sesion) : null

  // Al volver de una sesión, el panel sigue donde estaba
  const panel = useRef(null)
  const vuelta = useRef(null)
  const abrir = (s) => {
    vuelta.current = { alto: panel.current?.scrollTop ?? 0, foco: document.activeElement }
    const { ruta, state } = destinoSesion(s, location.search, montaje)
    navigate(ruta, { state })
  }
  const cambiarSesion = (s) => {
    const { ruta, state } = destinoSesion(s, location.state.busqueda, montaje)
    navigate(ruta, { state, replace: true })
  }
  useLayoutEffect(() => {
    if (enSesion || !vuelta.current) return
    const { alto, foco } = vuelta.current
    // Las gráficas se miden de nuevo al volver a verse
    const id = requestAnimationFrame(() => {
      vuelta.current = null
      if (panel.current) panel.current.scrollTop = alto
      if (foco?.isConnected) foco.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(id)
  }, [enSesion])

  const comunes = { sesiones, hoy, primera, rango, colores, onAbrir: abrir }

  if ((vista && !enSesion) || (enSesion && !cargando && !sesion)) return <Navigate to="/ejercicio" replace />

  return (
    <AppLayout
      rail={<Rail onMenuOpen={() => setSidebarOpen(true)} />}
      sidebarOpen={sidebarOpen}
      onCloseSidebar={() => setSidebarOpen(false)}
      sidebarCollapsed
      sidebar={<SidebarEjercicio onLogout={logout} />}
    >
      <div className="ej-raiz">
      <header className="hb-cabecera ej-cabecera">
        <h1>Ejercicio</h1>
        {!enSesion && (
        <nav className="hb-pestanas" role="tablist" aria-label="Vista">
          {PESTANAS.map(([clave, texto]) => (
            <button key={clave} role="tab" aria-selected={pestana === clave} onClick={() => cambiar('pestana', clave, 'resumen')}>{texto}</button>
          ))}
        </nav>
        )}
        {!enSesion && (
        <div className="hb-rangos" role="group" aria-label="Rango de fechas">
          {RANGOS.map(([clave, texto]) => (
            <button key={clave} aria-pressed={rango === clave} onClick={() => cambiar('rango', clave, RANGO_INICIAL, { replace: true })}>{texto}</button>
          ))}
        </div>
        )}
        <button className={enSesion ? 'hb-icono ej-al-final' : 'hb-icono'} onClick={actualizar} aria-label="Actualizar" title="Actualizar">
          <span className="material-icons" aria-hidden="true">refresh</span>
        </button>
      </header>

      {ejemplo && (
        <div className="ej-ejemplo" role="status">
          <strong>Datos de ejemplo, no son tuyos</strong>
          {!enSesion && <button className="hb-boton" onClick={() => cambiar('ejemplo', '', '', { replace: true })}>Salir del ejemplo</button>}
        </div>
      )}

      {enSesion && (
        <main className="hb-contenido">
          {cargando || !sesion ? <p className="hb-estado" role="status">Cargando sesión…</p> : (
            <SesionDetalle sesion={sesion} todas={sesiones} color={colores.color(nombreActividad(sesion))}
              enElRango={enRango(sesiones, ventana(rango, hoy, primera).desde, hoy).filter((s) => nombreActividad(s) === nombreActividad(sesion))}
              onAtras={() => navigate(-1)} onCambiar={cambiarSesion} />
          )}
        </main>
      )}

      {/* Oculto, no desmontado: conserva la agrupación, lo desplegado y «Ver más» */}
      <main className="hb-contenido" ref={panel} hidden={enSesion}>
        {cargando && <p className="hb-estado" role="status">Cargando ejercicio…</p>}
        {!cargando && !hayDatos && (
          <div className="hb-estado">
            <p>Aún no hay datos de ejercicio</p>
            {fallo && <p className="hb-nota">No se ha podido consultar el servidor.</p>}
            <p className="ej-botones">
              <button className="hb-boton" onClick={() => cambiar('ejemplo', '1', '', { replace: true })}>Ver con datos de ejemplo</button>
              {fallo && <button className="hb-boton" onClick={actualizar}>Reintentar</button>}
            </p>
          </div>
        )}

        {hayDatos && (
          <>
            {rango === 'todo' && (
              <p className="hb-rango">El histórico empieza en la primera importación: el primer dato es del {diaLargo(primera)}.</p>
            )}
            {pestana === 'resumen' && <Resumen {...comunes} />}
            {pestana === 'actividad' && <PorEjercicio {...comunes} actividad={actividad} onActividad={setActividad} />}
            {pestana === 'mapa' && <MapaTendencias {...comunes} fcReposo={fcReposo} />}
          </>
        )}
      </main>
      </div>
    </AppLayout>
  )
}

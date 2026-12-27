import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import Rail from '../components/layout/Rail'
import { coloresDe } from '../components/ejercicio/colores'
import MapaTendencias from '../components/ejercicio/MapaTendencias'
import PorEjercicio from '../components/ejercicio/PorEjercicio'
import Resumen from '../components/ejercicio/Resumen'
import SidebarEjercicio from '../components/ejercicio/SidebarEjercicio'
import { diaLargo } from '../lib/ejercicio/formato'
import { RANGOS, RANGO_INICIAL, leerRango } from '../lib/habitos/enlaces'
import { useAuth } from '../hooks/useAuth'
import { useEjercicio } from '../hooks/useEjercicio'
import '../styles/habitos.css'
import '../styles/ejercicio.css'

const PESTANAS = [['resumen', 'Resumen'], ['actividad', 'Por ejercicio'], ['mapa', 'Mapa y tendencias']]

export default function Ejercicio() {
  const { logout } = useAuth()
  const [params, setParams] = useSearchParams()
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
  const comunes = { sesiones, hoy, primera, rango, colores }

  return (
    <AppLayout
      rail={<Rail onMenuOpen={() => setSidebarOpen(true)} />}
      sidebarOpen={sidebarOpen}
      onCloseSidebar={() => setSidebarOpen(false)}
      sidebarCollapsed
      sidebar={<SidebarEjercicio onLogout={logout} />}
    >
      <header className="hb-cabecera ej-cabecera">
        <h1>Ejercicio</h1>
        <nav className="hb-pestanas" role="tablist" aria-label="Vista">
          {PESTANAS.map(([clave, texto]) => (
            <button key={clave} role="tab" aria-selected={pestana === clave} onClick={() => cambiar('pestana', clave, 'resumen')}>{texto}</button>
          ))}
        </nav>
        <div className="hb-rangos" role="group" aria-label="Rango de fechas">
          {RANGOS.map(([clave, texto]) => (
            <button key={clave} aria-pressed={rango === clave} onClick={() => cambiar('rango', clave, RANGO_INICIAL, { replace: true })}>{texto}</button>
          ))}
        </div>
        <button className="hb-icono" onClick={actualizar} aria-label="Actualizar" title="Actualizar">
          <span className="material-icons" aria-hidden="true">refresh</span>
        </button>
      </header>

      {ejemplo && (
        <div className="ej-ejemplo" role="status">
          <strong>Datos de ejemplo, no son tuyos</strong>
          <button className="hb-boton" onClick={() => cambiar('ejemplo', '', '', { replace: true })}>Salir del ejemplo</button>
        </div>
      )}

      <main className="hb-contenido">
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
    </AppLayout>
  )
}

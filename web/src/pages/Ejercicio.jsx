import { useState } from 'react'
import { Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import Rail from '../components/layout/Rail'
import Cabecera from '../components/ejercicio/Cabecera'
import Deporte from '../components/ejercicio/Deporte'
import PegarNatacion from '../components/ejercicio/PegarNatacion'
import Resumen from '../components/ejercicio/Resumen'
import SidebarEjercicio from '../components/ejercicio/SidebarEjercicio'
import { deporte, primerDia, resumen, ultimoConDatos } from '../lib/ejercicio/modelo'
import { desplazamientoDe, escribirEstado, leerEstado, limites, periodo } from '../lib/ejercicio/periodos'
import { useAuth } from '../hooks/useAuth'
import { useEjercicio } from '../hooks/useEjercicio'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/newsreader/latin-400.css'
import '@fontsource/newsreader/latin-500.css'
import '../styles/tokens-rediseno.css'
import '../styles/ejercicio.css'

export default function Ejercicio() {
  const { logout } = useAuth()
  const { vista: subruta } = useParams()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [pegando, setPegando] = useState(false)
  const estado = leerEstado(params)
  const { datos, fallo, cargando, hoy, actualizar } = useEjercicio(estado.ejemplo)

  // La pantalla vive en la dirección: «atrás» y recargar funcionan. El día pulsado, en el historial
  const ir = (cambios, opciones) => setParams(escribirEstado({ ...estado, ...cambios }), opciones)

  // Ya no hay subpáginas: la sesión es la vista «día» de un deporte
  if (subruta) return <Navigate to="/ejercicio" replace />

  const p = periodo(estado.periodo, estado.desplazamiento, hoy)
  const sesiones = datos?.sesiones ?? []
  const puede = limites(p, primerDia(sesiones))
  const enDeporte = estado.vista === 'deporte'
  const vista = sesiones.length === 0 ? null : enDeporte
    ? deporte(datos, estado.deporte, p, hoy, estado.sesion, estado.metrica)
    : resumen(datos, p, hoy, location.state?.dia)

  if (!cargando && !fallo && sesiones.length > 0 && !vista) return <Navigate to="/ejercicio" replace />

  const abrirSesion = (s) => {
    const delDia = sesiones.filter((x) => x.sp === s.sp && x.fecha === s.fecha)
    ir({ vista: 'deporte', deporte: s.sp, periodo: 'dia', desplazamiento: desplazamientoDe('dia', s.fecha, hoy), sesion: delDia.indexOf(s) })
  }
  const ultimo = vista ? ultimoConDatos(sesiones, p, enDeporte ? estado.deporte : null) : null
  const destino = ultimo ? desplazamientoDe(estado.periodo, ultimo, hoy) : estado.desplazamiento
  const irADatos = destino === p.off ? null : () => ir({ desplazamiento: destino, sesion: 0 })
  const verMes = (desplazamiento) => ir({ periodo: 'mes', desplazamiento, sesion: 0 })
  // Con los datos de ejemplo no se escribe nada
  const pegar = estado.ejemplo ? undefined : () => setPegando(true)
  const verNatacion = (fecha) => {
    setPegando(false)
    ir({ vista: 'deporte', deporte: 'nat', periodo: 'dia', desplazamiento: desplazamientoDe('dia', fecha, hoy), sesion: 0 })
  }

  return (
    <AppLayout
      rail={<Rail onMenuOpen={() => setSidebarOpen(true)} />}
      sidebarOpen={sidebarOpen}
      onCloseSidebar={() => setSidebarOpen(false)}
      sidebarCollapsed
      sidebar={<SidebarEjercicio onLogout={logout} />}
    >
      <main className="ej-raiz">
        <div className="ej-hoja">
          <Cabecera
            estado={estado} p={p} puede={puede} deporte={enDeporte ? vista?.nombre : null}
            onResumen={() => ir({ vista: 'resumen' })}
            onPeriodo={(clave) => ir({ periodo: clave, desplazamiento: 0, sesion: 0 })}
            onMover={(paso) => ir({ desplazamiento: p.off + paso, sesion: 0 })}
            onActualizar={actualizar}
            onPegar={pegar}
          />

          {estado.ejemplo && (
            <div className="ej-ejemplo" role="status">
              <strong>Datos de ejemplo, no son tuyos</strong>
              <button className="ej-enlace" onClick={() => setParams({}, { replace: true })}>Salir del ejemplo</button>
            </div>
          )}

          {cargando && (
            <div className="ej-esqueleto" role="status" aria-label="Cargando ejercicio">
              <div style={{ height: 90 }} /><div style={{ height: 130 }} /><div style={{ height: 260 }} />
            </div>
          )}

          {!cargando && !vista && (
            <div className="ej-estado">
              <p>{fallo ? 'No se ha podido cargar el ejercicio. Revisa la conexión.' : 'Aún no hay datos de ejercicio.'}</p>
              <div className="ej-saltos">
                {fallo && <button className="ej-boton ej-pulsable" onClick={actualizar}>Reintentar</button>}
                <button className="ej-boton ej-pulsable" onClick={() => ir({ ejemplo: true })}>Ver con datos de ejemplo</button>
              </div>
            </div>
          )}

          {vista && !enDeporte && (
            <Resumen
              vista={vista} tipo={p.tipo} onSesion={abrirSesion} onMes={verMes} onIrADatos={irADatos}
              onDeporte={(sp) => ir({ vista: 'deporte', deporte: sp, sesion: 0 })}
              onDia={(dia) => setParams(params, { replace: true, state: { dia } })}
            />
          )}
          {vista && enDeporte && (
            <Deporte
              vista={vista} tipo={p.tipo} onSesion={abrirSesion} onMes={verMes} onIrADatos={irADatos}
              onMetrica={(metrica) => ir({ metrica }, { replace: true })}
              onPegar={pegar}
            />
          )}
        </div>
        {pegando && <PegarNatacion onCerrar={() => setPegando(false)} onGuardado={actualizar} onVer={verNatacion} />}
      </main>
    </AppLayout>
  )
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import Rail from '../components/layout/Rail'
import CabeceraModulo from '../components/layout/CabeceraModulo'
import SidebarHabitos from '../components/habitos/SidebarHabitos'
import Resumen from '../components/habitos/Resumen'
import Lista from '../components/habitos/Lista'
import Detalle from '../components/habitos/Detalle'
import Calculo from '../components/habitos/Calculo'
import { PESTANAS, RANGOS, habitoDeDireccion, leerPestana, leerRango, urlHabito, urlPanel } from '../lib/habitos/enlaces'
import { DIAS_DESCARGA, fichas as crearFichas, kpis as crearKpis, primerDiaDe, resumenCategorias, textoRango } from '../lib/habitos/panel'
import { useHabitos } from '../hooks/useHabitos'
import { useAuth } from '../hooks/useAuth'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/newsreader/latin-400.css'
import '@fontsource/newsreader/latin-500.css'
import '../styles/tokens-rediseno.css'
import '../styles/habitos.css'

export default function Habitos() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const { id } = useParams()
  const [params] = useSearchParams()
  const location = useLocation()
  const tipoNavegacion = useNavigationType()
  const pestana = leerPestana(params)
  const idElegido = params.get('habito')
  const categoria = params.get('categoria') == null ? null : Number(params.get('categoria'))
  const [rango, setRango] = useState(() => leerRango(params))
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const contenido = useRef(null)
  const posiciones = useRef(new Map())
  const { habitos, definiciones, registrosTareas, desde, hoy, cargando, error, actualizar } = useHabitos(rango, DIAS_DESCARGA)

  const categorias = useMemo(
    () => [...(definiciones?.categorias ?? [])].sort((a, b) => a.orden - b.orden || a.id - b.id), [definiciones])
  const listo = !cargando && !error && habitos.length > 0
  const panel = useMemo(() => {
    if (!listo) return null
    const lista = crearFichas(habitos, categorias, rango, hoy, definiciones.tareas)
    const grupos = resumenCategorias(habitos, lista, categorias, desde, hoy)
    return { lista, grupos, kpis: crearKpis(habitos, lista, hoy, rango), primero: primerDiaDe(habitos, hoy) }
  }, [listo, habitos, categorias, definiciones, rango, desde, hoy])

  // El desplegable de «Por hábito» y sus flechas van por categorías
  const porCategorias = useMemo(() => panel?.grupos.flatMap((g) => g.fichas) ?? [], [panel])
  const { elegido, noExiste } = habitoDeDireccion(idElegido, habitos, porCategorias[0]?.d)

  // Se apunta al pulsar, antes de cambiar de página, y al desplazarse (para «adelante» y «atrás»)
  const guardarPosicion = () => {
    if (contenido.current) posiciones.current.set(location.key, contenido.current.scrollTop)
  }
  const ir = (cambios, opciones) => {
    guardarPosicion()
    navigate(urlPanel({ pestana, habito: idElegido, categoria, rango, ...cambios }), opciones)
  }
  const verHabito = (habito) => ir({ pestana: 'habito', habito }, { state: { de: pestana === 'habitos' ? 'habitos' : 'resumen' } })

  // La dirección siempre dice qué pestaña, hábito y rango se están viendo
  useEffect(() => {
    // Las direcciones del detalle antiguo (/habitos/5) llevan a la pestaña del hábito
    if (id) {
      navigate(urlHabito(id, rango), { replace: true })
      return
    }
    const corregirHabito = pestana === 'habito' && elegido && String(elegido.habito.id) !== idElegido
    const antigua = params.has('pestana') && params.get('pestana') !== pestana
    if (!corregirHabito && !antigua && leerRango(params) === rango) return
    navigate(urlPanel({ pestana, habito: corregirHabito ? elegido.habito.id : idElegido, categoria, rango }), {
      replace: true, state: corregirHabito && noExiste ? { aviso: true } : location.state,
    })
  }, [id, pestana, elegido, idElegido, noExiste, categoria, rango, params, location.state, navigate])

  // El contenido se desplaza dentro del panel: una entrada nueva empieza arriba y «volver» regresa
  useLayoutEffect(() => {
    const caja = contenido.current
    if (!caja) return
    if (tipoNavegacion === 'REPLACE') {
      posiciones.current.set(location.key, caja.scrollTop)
      return
    }
    const destino = tipoNavegacion === 'POP' ? posiciones.current.get(location.key) ?? 0 : 0
    caja.scrollTop = destino
    const cuadro = requestAnimationFrame(() => { caja.scrollTop = destino })
    return () => cancelAnimationFrame(cuadro)
  }, [location.key, tipoNavegacion])

  const ficha = panel?.lista.find((f) => f.d === elegido)
  const [calculo, setCalculo] = useState(null)

  return (
    <AppLayout
      rail={<Rail onMenuOpen={() => setSidebarOpen(true)} />}
      sidebarOpen={sidebarOpen}
      onCloseSidebar={() => setSidebarOpen(false)}
      sidebarCollapsed
      sidebar={<SidebarHabitos onLogout={logout} />}
    >
      <main className="hb-raiz" ref={contenido} onScroll={guardarPosicion} onClickCapture={guardarPosicion}>
        <div className="hb-hoja">
          <CabeceraModulo modulo="habitos">
            <nav className="hb-pestanas" role="tablist" aria-label="Vista">
              {PESTANAS.map(([clave, texto]) => (
                <button key={clave} role="tab" aria-selected={pestana === clave} onClick={() => ir({ pestana: clave, categoria: null })}>{texto}</button>
              ))}
            </nav>
            <div className="hb-rangos" role="group" aria-label="Rango de análisis">
              {RANGOS.map(([clave, texto]) => (
                <button key={clave} aria-pressed={rango === clave} onClick={() => setRango(clave)}>{texto}</button>
              ))}
            </div>
            <button className="hb-boton hb-icono" onClick={actualizar} aria-label="Actualizar" title="Actualizar">
              <span className="material-icons" aria-hidden="true">refresh</span>
            </button>
          </CabeceraModulo>
          <p className="hb-nota hb-rango">{desde ? textoRango(rango, desde, hoy) : ' '}</p>

          {error && (
            <div className="hb-estado" role="alert">
              <p>{error}</p>
              <button className="hb-boton" onClick={actualizar}>Reintentar</button>
            </div>
          )}
          {cargando && <p className="hb-estado" role="status">Cargando hábitos…</p>}
          {!cargando && !error && habitos.length === 0 && (
            <p className="hb-estado">Todavía no hay hábitos. Aparecerán cuando el móvil los sincronice.</p>
          )}

          {panel && pestana === 'resumen' && (
            <Resumen rango={rango} kpis={panel.kpis} lista={panel.lista} categorias={panel.grupos} onHabito={verHabito} onCalculo={setCalculo}
              onCategoria={(c) => ir({ pestana: 'habitos', categoria: c })} />
          )}
          {panel && pestana === 'habitos' && (
            <Lista rango={rango} categorias={panel.grupos} categoria={categoria} total={panel.lista.length} hoy={hoy} primero={panel.primero}
              onFiltro={(c) => ir({ categoria: c }, { replace: true })} onHabito={verHabito} onCalculo={setCalculo} />
          )}
          {panel && pestana === 'habito' && ficha && (
            <>
              {location.state?.aviso && <p className="hb-aviso" role="status">El hábito de la dirección no existe; se muestra «{ficha.nombre}».</p>}
              <Detalle rango={rango} desde={desde} tareas={definiciones.tareas} registrosTareas={registrosTareas}
                fichas={porCategorias.map((f) => panel.lista.find((x) => x.id === f.id))} ficha={ficha} hoy={hoy}
                volver={location.state?.de === 'habitos' ? 'Hábitos' : 'Resumen'}
                onVolver={() => ir({ pestana: location.state?.de === 'habitos' ? 'habitos' : 'resumen', categoria: null })}
                onElegir={(habito) => ir({ habito }, { replace: true, state: location.state })} onCalculo={setCalculo} />
            </>
          )}
        </div>
        {calculo && panel && (
          <Calculo que={calculo} datos={habitos} categorias={definiciones.categorias} rangoTexto={textoRango(rango, desde, hoy)} hoy={hoy}
            onCerrar={() => setCalculo(null)} />
        )}
      </main>
    </AppLayout>
  )
}

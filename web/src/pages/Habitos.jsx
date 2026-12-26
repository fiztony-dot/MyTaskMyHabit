import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import Rail from '../components/layout/Rail'
import SidebarHabitos from '../components/habitos/SidebarHabitos'
import Cifra from '../components/habitos/Cifra'
import EnlaceHabito from '../components/habitos/EnlaceHabito'
import TarjetaHabito from '../components/habitos/TarjetaHabito'
import Estadisticas from '../components/habitos/Estadisticas'
import PorHabito from '../components/habitos/PorHabito'
import { racha, tanto } from '../components/habitos/comun'
import { porcentajeGeneral } from '../lib/habitos/calculo'
import { RANGOS, habitoDeDireccion, leerRango, urlHabito, urlPanel } from '../lib/habitos/enlaces'
import { formatear } from '../lib/habitos/fechas'
import { DIAS_ANTERIORES, DIAS_TENDENCIA } from '../lib/habitos/estadisticas'
import { useHabitos } from '../hooks/useHabitos'
import { useAuth } from '../hooks/useAuth'
import '../styles/habitos.css'

const PESTANAS = [['hoy', 'Hoy'], ['estadisticas', 'Estadísticas'], ['habito', 'Por hábito']]
const FILTROS = { todos: () => true, activos: (d) => !d.habito.pausado, pausa: (d) => d.habito.pausado, criticos: (d) => d.critico }

export default function Habitos() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const { id } = useParams()
  const [params] = useSearchParams()
  const location = useLocation()
  const tipoNavegacion = useNavigationType()
  const pestana = PESTANAS.find(([clave]) => clave === params.get('pestana'))?.[0] ?? 'hoy'
  const idElegido = params.get('habito')
  const [rangoSel, setRangoSel] = useState(() => leerRango(params))
  const [filtro, setFiltro] = useState('todos')
  const [categoria, setCategoria] = useState(null)
  const [agrupar, setAgrupar] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  // Aquí y no en la pestaña: así sigue puesto al volver atrás
  const [categoriaRanking, setCategoriaRanking] = useState(null)
  const [ordenHabitos, setOrdenHabitos] = useState('categoria')
  const contenido = useRef(null)
  const posiciones = useRef(new Map())
  const { habitos, definiciones, registrosTareas, desde, hoy, cargando, error, actualizar } = useHabitos(
    rangoSel, pestana === 'hoy' ? 0 : DIAS_TENDENCIA + DIAS_ANTERIORES)

  const categorias = useMemo(
    () => [...(definiciones?.categorias ?? [])].sort((a, b) => a.orden - b.orden || a.id - b.id), [definiciones])
  const visibles = habitos.filter((d) => FILTROS[filtro](d) && (categoria == null || d.habito.categoria_id === categoria))
  const grupos = [...categorias, { id: null, nombre: 'Sin categoría' }]
    .map((c) => ({
      ...c,
      habitos: visibles.filter((d) => c.id == null
        ? !categorias.some((x) => x.id === d.habito.categoria_id)
        : d.habito.categoria_id === c.id),
    }))
    .filter((c) => c.habitos.length > 0)

  // El desplegable de «Por hábito» incluye todos, sin los filtros de «Hoy»
  const todosPorCategoria = [...categorias, { id: null, nombre: 'Sin categoría' }]
    .map((c) => ({
      ...c,
      habitos: habitos.filter((d) => (c.id == null
        ? !categorias.some((x) => x.id === d.habito.categoria_id)
        : d.habito.categoria_id === c.id)),
    }))
    .filter((c) => c.habitos.length > 0)
  const { elegido, noExiste } = habitoDeDireccion(idElegido, habitos, todosPorCategoria[0]?.habitos[0])
  // El color sigue a la categoría, no a su posición en ningún ranking
  const colores = useMemo(
    () => new Map([...categorias.map((c, i) => [c.id, `var(--hb-cat-${(i % 8) + 1})`]), [null, 'var(--section-resto)']]), [categorias])
  // Se apunta al pulsar, antes de cambiar de página, y al desplazarse (para «adelante» y «atrás»)
  const guardarPosicion = () => {
    if (contenido.current) posiciones.current.set(location.key, contenido.current.scrollTop)
  }
  const irAPestana = (clave, habito = idElegido) => {
    guardarPosicion()
    navigate(urlPanel({ pestana: clave, habito, rango: rangoSel }))
  }
  // La dirección siempre dice qué hábito y qué rango se están viendo
  useEffect(() => {
    // Las direcciones del detalle antiguo (/habitos/5) llevan a la pestaña del hábito
    if (id) {
      navigate(urlHabito(id, rangoSel), { replace: true })
      return
    }
    const corregir = pestana === 'habito' && elegido && String(elegido.habito.id) !== idElegido
    if (!corregir && leerRango(params) === rangoSel) return
    navigate(urlPanel({ pestana, habito: corregir ? elegido.habito.id : idElegido, rango: rangoSel }), {
      replace: true, state: corregir && noExiste ? { aviso: true } : location.state,
    })
  }, [id, pestana, elegido, idElegido, noExiste, rangoSel, params, location.state, navigate])

  // El contenido se desplaza dentro del panel, así que el navegador no recuerda la posición:
  // una entrada nueva empieza arriba y «volver» regresa a donde se estaba
  useLayoutEffect(() => {
    const caja = contenido.current
    if (!caja) return
    if (tipoNavegacion === 'REPLACE') {
      posiciones.current.set(location.key, caja.scrollTop)
      return
    }
    const destino = tipoNavegacion === 'POP' ? posiciones.current.get(location.key) ?? 0 : 0
    caja.scrollTop = destino
    // Otra vez tras pintar, por si alguna gráfica aún no tenía su alto
    const cuadro = requestAnimationFrame(() => { caja.scrollTop = destino })
    return () => cancelAnimationFrame(cuadro)
  }, [location.key, tipoNavegacion])

  const bloques = agrupar ? grupos : visibles.length ? [{ id: 'todos', habitos: visibles }] : []
  const chips = [
    ['todos', 'Todos', habitos.length],
    ['activos', 'Activos', habitos.filter((d) => !d.habito.pausado).length],
    ['pausa', 'En pausa', habitos.filter((d) => d.habito.pausado).length],
    ['criticos', 'Críticos', habitos.filter((d) => d.critico).length],
  ]

  const general = porcentajeGeneral(habitos, hoy)
  const mejor = habitos.filter((d) => !d.habito.pausado)
    .reduce((m, d) => (d.racha.actual > (m?.racha.actual ?? 0) ? d : m), null)

  return (
    <AppLayout
      rail={<Rail onMenuOpen={() => setSidebarOpen(true)} />}
      sidebarOpen={sidebarOpen}
      onCloseSidebar={() => setSidebarOpen(false)}
      // La columna solo queda como menú de la app en móvil (tema, contraseña, salir)
      sidebarCollapsed
      sidebar={<SidebarHabitos onLogout={logout} />}
    >
      <header className="hb-cabecera">
        <h1>Hábitos</h1>
        <nav className="hb-pestanas" role="tablist" aria-label="Vista">
          {PESTANAS.map(([clave, texto]) => (
            <button key={clave} role="tab" aria-selected={pestana === clave} onClick={() => irAPestana(clave)}>{texto}</button>
          ))}
        </nav>
        <div className="hb-rangos" role="group" aria-label="Rango de fechas">
          {RANGOS.map(([clave, texto]) => (
            <button key={clave} aria-pressed={rangoSel === clave} onClick={() => setRangoSel(clave)}>{texto}</button>
          ))}
        </div>
        <button className="hb-icono" onClick={actualizar} aria-label="Actualizar" title="Actualizar">
          <span className="material-icons" aria-hidden="true">refresh</span>
        </button>
      </header>

      <main className="hb-contenido" ref={contenido} onScroll={guardarPosicion} onClickCapture={guardarPosicion}>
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

        {!cargando && !error && habitos.length > 0 && pestana === 'estadisticas' && (
          <Estadisticas habitos={habitos} categorias={categorias} colores={colores} desde={desde} hoy={hoy} rango={rangoSel}
            categoriaRanking={categoriaRanking} onCategoriaRanking={setCategoriaRanking}
            orden={ordenHabitos} onOrden={setOrdenHabitos} />
        )}

        {!cargando && !error && habitos.length > 0 && pestana === 'habito' && elegido && (
          <>
            {location.state?.aviso && (
              <p className="hb-aviso" role="status">El hábito de la dirección no existe; se muestra «{elegido.habito.nombre}».</p>
            )}
            <PorHabito grupos={todosPorCategoria} elegido={elegido} desde={desde} hoy={hoy}
              tareas={definiciones.tareas} registrosTareas={registrosTareas}
              onElegir={(h) => irAPestana('habito', h)} />
          </>
        )}

        {!cargando && !error && habitos.length > 0 && pestana === 'hoy' && (
          <>
            <p className="hb-rango">
              Del {formatear(desde)} al {formatear(hoy)} · cumplimiento y rachas de periodos cerrados; con «Todo», como en el móvil.
            </p>
            <div className="hb-resumen">
              <Cifra valor={habitos.filter((d) => !d.habito.pausado).length} texto="activos" />
              <Cifra valor={tanto(general)} texto="cumplimiento global" />
              <Cifra valor={mejor ? racha(mejor.habito, mejor.racha.actual) : '—'} texto="mejor racha actual" detalle={mejor && <EnlaceHabito id={mejor.habito.id} nombre={mejor.habito.nombre} rango={rangoSel} />} />
              <Cifra valor={habitos.filter((d) => d.critico).length} texto="críticos hoy" />
              <Cifra valor={habitos.filter((d) => d.habito.pausado).length} texto="en pausa" />
            </div>

            <div className="hb-filtros">
              <div className="hb-segmentos" role="group" aria-label="Estado">
                {chips.map(([clave, texto, n]) => (
                  <button key={clave} aria-pressed={filtro === clave} onClick={() => setFiltro(clave)}>{texto} <small>{n}</small></button>
                ))}
              </div>
              <div className="hb-segmentos" role="group" aria-label="Categoría">
                <button aria-pressed={categoria == null} onClick={() => setCategoria(null)}>Todas las categorías</button>
                {categorias.map((c) => (
                  <button key={c.id} aria-pressed={categoria === c.id} onClick={() => setCategoria(c.id)}>
                    {c.nombre} <small>{habitos.filter((d) => d.habito.categoria_id === c.id).length}</small>
                  </button>
                ))}
              </div>
              <label className="hb-agrupar">
                <input type="checkbox" checked={agrupar} onChange={(e) => setAgrupar(e.target.checked)} />
                Agrupar por categoría
              </label>
            </div>

            {bloques.length === 0 && <p className="hb-estado">Ningún hábito cumple el filtro.</p>}
            {bloques.map((g) => (
              <section key={g.id ?? 'sin'}>
                {g.nombre && <h2 className="hb-categoria">{g.nombre}</h2>}
                <ul className="hb-cuadricula">
                  {g.habitos.map((d) => <TarjetaHabito totalTareas={definiciones.tareas.filter((t) => t.habito_id === d.habito.id).length} key={d.habito.id} dato={d} enlace={urlHabito(d.habito.id, rangoSel)} />)}
                </ul>
              </section>
            ))}
          </>
        )}
      </main>
    </AppLayout>
  )
}

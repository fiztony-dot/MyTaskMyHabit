import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import Rail from '../components/layout/Rail'
import SidebarHabitos from '../components/habitos/SidebarHabitos'
import DetalleHabito, { Cifra } from '../components/habitos/DetalleHabito'
import TarjetaHabito from '../components/habitos/TarjetaHabito'
import Estadisticas from '../components/habitos/Estadisticas'
import PorHabito from '../components/habitos/PorHabito'
import { racha, tanto } from '../components/habitos/comun'
import { porcentajeGeneral } from '../lib/habitos/calculo'
import { formatear } from '../lib/habitos/fechas'
import { DIAS_ANTERIORES, DIAS_TENDENCIA } from '../lib/habitos/estadisticas'
import { useHabitos } from '../hooks/useHabitos'
import { useAuth } from '../hooks/useAuth'
import '../styles/habitos.css'

const RANGOS = [['30d', '30 días'], ['90d', '90 días'], ['12m', '12 meses'], ['todo', 'Todo']]
const PESTANAS = [['hoy', 'Hoy'], ['estadisticas', 'Estadísticas'], ['habito', 'Por hábito']]
const FILTROS = { todos: () => true, activos: (d) => !d.habito.pausado, pausa: (d) => d.habito.pausado, criticos: (d) => d.critico }

export default function Habitos() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const pestana = PESTANAS.find(([clave]) => clave === params.get('pestana'))?.[0] ?? 'hoy'
  const idElegido = params.get('habito')
  const [rangoSel, setRangoSel] = useState('12m')
  const [filtro, setFiltro] = useState('todos')
  const [categoria, setCategoria] = useState(null)
  const [agrupar, setAgrupar] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(false)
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
  const elegido = habitos.find((d) => String(d.habito.id) === idElegido) ?? todosPorCategoria[0]?.habitos[0]
  // El color sigue a la categoría, no a su posición en ningún ranking
  const colores = useMemo(
    () => new Map([...categorias.map((c, i) => [c.id, `var(--hb-cat-${(i % 8) + 1})`]), [null, 'var(--section-resto)']]), [categorias])
  const irAPestana = (clave, habito = idElegido) => setParams({
    ...(clave === 'hoy' ? {} : { pestana: clave }), ...(habito ? { habito: String(habito) } : {}),
  })
  // La dirección siempre dice qué hábito se está viendo
  useEffect(() => {
    if (pestana === 'habito' && elegido && String(elegido.habito.id) !== idElegido) {
      setParams({ pestana, habito: String(elegido.habito.id) }, { replace: true })
    }
  }, [pestana, elegido, idElegido, setParams])

  const bloques = agrupar ? grupos : visibles.length ? [{ id: 'todos', habitos: visibles }] : []
  const chips = [
    ['todos', 'Todos', habitos.length],
    ['activos', 'Activos', habitos.filter((d) => !d.habito.pausado).length],
    ['pausa', 'En pausa', habitos.filter((d) => d.habito.pausado).length],
    ['criticos', 'Críticos', habitos.filter((d) => d.critico).length],
  ]

  const seleccionado = id ? habitos.find((d) => String(d.habito.id) === id) : null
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
        {!id && (
          <nav className="hb-pestanas" role="tablist" aria-label="Vista">
            {PESTANAS.map(([clave, texto]) => (
              <button key={clave} role="tab" aria-selected={pestana === clave} onClick={() => irAPestana(clave)}>{texto}</button>
            ))}
          </nav>
        )}
        <div className="hb-rangos" role="group" aria-label="Rango de fechas">
          {RANGOS.map(([clave, texto]) => (
            <button key={clave} aria-pressed={rangoSel === clave} onClick={() => setRangoSel(clave)}>{texto}</button>
          ))}
        </div>
        <button className="hb-icono" onClick={actualizar} aria-label="Actualizar" title="Actualizar">
          <span className="material-icons" aria-hidden="true">refresh</span>
        </button>
      </header>

      <main className="hb-contenido">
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

        {!cargando && !error && habitos.length > 0 && seleccionado && (
          <DetalleHabito
            key={seleccionado.habito.id} dato={seleccionado} desde={desde} registrosTareas={registrosTareas}
            tareas={definiciones.tareas.filter((t) => t.habito_id === seleccionado.habito.id)}
            onVolver={() => navigate('/habitos')}
            onEstadisticas={() => navigate(`/habitos?pestana=habito&habito=${seleccionado.habito.id}`)}
          />
        )}

        {!cargando && !error && habitos.length > 0 && !seleccionado && pestana === 'estadisticas' && (
          <Estadisticas habitos={habitos} categorias={categorias} colores={colores} desde={desde} hoy={hoy} />
        )}

        {!cargando && !error && habitos.length > 0 && !seleccionado && pestana === 'habito' && elegido && (
          <PorHabito grupos={todosPorCategoria} elegido={elegido} desde={desde} hoy={hoy}
            onElegir={(h) => irAPestana('habito', h)} />
        )}

        {!cargando && !error && habitos.length > 0 && !seleccionado && pestana === 'hoy' && (
          <>
            <p className="hb-rango">
              Del {formatear(desde)} al {formatear(hoy)} · cumplimiento y rachas de periodos cerrados; con «Todo», como en el móvil.
            </p>
            <div className="hb-resumen">
              <Cifra valor={habitos.filter((d) => !d.habito.pausado).length} texto="activos" />
              <Cifra valor={tanto(general)} texto="cumplimiento global" />
              <Cifra valor={mejor ? racha(mejor.habito, mejor.racha.actual) : '—'} texto="mejor racha actual" detalle={mejor?.habito.nombre} />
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
                  {g.habitos.map((d) => <TarjetaHabito totalTareas={definiciones.tareas.filter((t) => t.habito_id === d.habito.id).length} key={d.habito.id} dato={d} onAbrir={() => navigate(`/habitos/${d.habito.id}`)} />)}
                </ul>
              </section>
            ))}
          </>
        )}
      </main>
    </AppLayout>
  )
}

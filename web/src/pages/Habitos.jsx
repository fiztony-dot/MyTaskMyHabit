import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import Rail from '../components/layout/Rail'
import SidebarHabitos from '../components/habitos/SidebarHabitos'
import DetalleHabito, { Cifra } from '../components/habitos/DetalleHabito'
import TarjetaHabito from '../components/habitos/TarjetaHabito'
import { racha, tanto } from '../components/habitos/comun'
import { porcentajeGeneral } from '../lib/habitos/calculo'
import { formatear } from '../lib/habitos/fechas'
import { useHabitos } from '../hooks/useHabitos'
import { useAuth } from '../hooks/useAuth'
import '../styles/habitos.css'

const RANGOS = [['30d', '30 días'], ['90d', '90 días'], ['12m', '12 meses'], ['todo', 'Todo']]
const FILTROS = { todos: () => true, activos: (d) => !d.habito.pausado, pausa: (d) => d.habito.pausado, criticos: (d) => d.critico }

export default function Habitos() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const { id } = useParams()
  const [rangoSel, setRangoSel] = useState('12m')
  const [filtro, setFiltro] = useState('todos')
  const [categoria, setCategoria] = useState(null)
  const [agrupar, setAgrupar] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { habitos, definiciones, registrosTareas, desde, hoy, cargando, error, actualizar } = useHabitos(rangoSel)

  const categorias = [...(definiciones?.categorias ?? [])].sort((a, b) => a.orden - b.orden || a.id - b.id)
  const visibles = habitos.filter((d) => FILTROS[filtro](d) && (categoria == null || d.habito.categoria_id === categoria))
  const grupos = [...categorias, { id: null, nombre: 'Sin categoría' }]
    .map((c) => ({
      ...c,
      habitos: visibles.filter((d) => c.id == null
        ? !categorias.some((x) => x.id === d.habito.categoria_id)
        : d.habito.categoria_id === c.id),
    }))
    .filter((c) => c.habitos.length > 0)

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
        <div className="hb-segmentos" role="group" aria-label="Rango de fechas">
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
          />
        )}

        {!cargando && !error && habitos.length > 0 && !seleccionado && (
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

import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import Rail from '../components/layout/Rail'
import SidebarHabitos from '../components/habitos/SidebarHabitos'
import DetalleHabito, { Cifra } from '../components/habitos/DetalleHabito'
import { ESTADOS, racha, tanto, textoPeriodo } from '../components/habitos/comun'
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

  const seleccionado = id ? habitos.find((d) => String(d.habito.id) === id) : null
  const general = porcentajeGeneral(habitos, hoy)
  const mejor = habitos.filter((d) => !d.habito.pausado)
    .reduce((m, d) => (d.racha.actual > (m?.racha.actual ?? 0) ? d : m), null)

  return (
    <AppLayout
      rail={<Rail onMenuOpen={() => setSidebarOpen(true)} />}
      sidebarOpen={sidebarOpen}
      onCloseSidebar={() => setSidebarOpen(false)}
      sidebar={
        <SidebarHabitos
          categorias={categorias} categoria={categoria} filtro={filtro} habitos={habitos} onLogout={logout}
          onCategoria={(c) => { setCategoria(c); setSidebarOpen(false); navigate('/habitos') }}
          onFiltro={(f) => { setFiltro(f); setSidebarOpen(false); navigate('/habitos') }}
        />
      }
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
            <p className="hb-nota">
              Del {formatear(desde)} al {formatear(hoy)}. Cumplimiento y rachas cuentan periodos cerrados; con «Todo»
              son las mismas cifras que en el móvil.
            </p>
            <div className="hb-cifras">
              <Cifra valor={habitos.filter((d) => !d.habito.pausado).length} texto="activos" />
              <Cifra valor={tanto(general)} texto="cumplimiento global" />
              <Cifra valor={mejor ? racha(mejor.habito, mejor.racha.actual) : '—'} texto="mejor racha actual" detalle={mejor?.habito.nombre} />
              <Cifra valor={habitos.filter((d) => d.critico).length} texto="críticos hoy" />
              <Cifra valor={habitos.filter((d) => d.habito.pausado).length} texto="en pausa" />
            </div>

            {grupos.length === 0 && <p className="hb-estado">Ningún hábito cumple el filtro.</p>}
            {grupos.map((g) => (
              <section key={g.id ?? 'sin'}>
                <h2 className="hb-categoria">{g.nombre}</h2>
                <ul className="hb-lista">
                  {g.habitos.map((d) => <Fila key={d.habito.id} dato={d} onAbrir={() => navigate(`/habitos/${d.habito.id}`)} />)}
                </ul>
              </section>
            ))}
          </>
        )}
      </main>
    </AppLayout>
  )
}

function Fila({ dato, onAbrir }) {
  const { habito } = dato
  return (
    <li>
      <button className={`hb-habito${dato.critico ? ' hb-habito--critico' : ''}`} onClick={onAbrir}>
        <span className={`hb-celda hb-${dato.hoyEstado}`} title={ESTADOS[dato.hoyEstado]} />
        <span className="hb-habito-texto">
          <strong>{habito.nombre}</strong>
          <span className="hb-nota">{ESTADOS[dato.hoyEstado]} · {textoPeriodo(dato)}</span>
          <span className="hb-nota">Racha {racha(habito, dato.racha.actual)} · mejor {racha(habito, dato.racha.mejor)}</span>
          <span className="hb-progreso"><span style={{ width: tanto(dato.pct).replace(' ', '') }} /></span>
        </span>
        <span className="hb-habito-fin">
          <strong>{tanto(dato.pct)}</strong>
          {dato.critico && <span className="hb-etiqueta"><span className="material-icons" aria-hidden="true">warning</span>Crítico</span>}
        </span>
      </button>
    </li>
  )
}

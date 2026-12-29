import { getTareas } from '../../api/tareas'
import { getCategorias } from '../../api/categorias'
import { clasificarSidebar, sortPrioFecha } from '../../hooks/useFiltros'
import { getIconColor } from '../../lib/iconColors'
import { Cargando, Cifra, Fallo, Nota, useCarga } from './comun'

// Se pintan más de las que caben: el bloque enseña las que entran enteras
const CUANTAS = 30

const pedir = () => Promise.all([getTareas(), getCategorias().catch(() => [])])

const fechaDe = (t) => t.fecha_limite?.substring(0, 10) ?? '9999-99-99'
const porFecha = (a, b) => fechaDe(a).localeCompare(fechaDe(b))
  || (a.hora_limite ?? '99').localeCompare(b.hora_limite ?? '99') || sortPrioFecha(a, b)

function cuando(t) {
  if (!t.fecha_limite) return 'Sin fecha'
  const [y, m, d] = fechaDe(t).split('-').map(Number)
  const hoy = new Date()
  const dias = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) / 86_400_000)
  if (dias === -1) return 'Ayer'
  if (dias === 0) return t.hora_limite ? `Hoy ${t.hora_limite.substring(0, 5)}` : 'Hoy'
  if (dias === 1) return 'Mañana'
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
}

export function Vista({ datos, fallo, cargando, reintentar }) {
  if (cargando) return <Cargando />
  if (fallo) return <Fallo texto="No se han podido cargar las tareas." onReintentar={reintentar} />

  const [tareas, categorias] = datos
  // Las mismas que cuenta el módulo: sin las completadas ni las de la bandeja
  const abiertas = tareas.filter((t) => !t.esta_completada && !t.pendiente_clasificar)
  if (!abiertas.length) return <Nota>No tienes tareas pendientes.</Nota>

  const hoy = abiertas.filter((t) => clasificarSidebar(t) === 'hoy').length
  const atrasadas = abiertas.filter((t) => clasificarSidebar(t) === 'vencidas').length
  const colorDe = (t) => {
    if (clasificarSidebar(t) === 'vencidas') return 'var(--rd-baja)'
    const cat = categorias.find((c) => c.id === t.categoria_id)
    return cat ? getIconColor(cat.icono) : 'var(--rd-trazo)'
  }

  return (
    <>
      {hoy > 0 && <Cifra valor={hoy}>para hoy{atrasadas > 0 ? ` y ${atrasadas} ${atrasadas === 1 ? 'atrasada' : 'atrasadas'}` : ''}</Cifra>}
      {hoy === 0 && atrasadas > 0 && <Cifra valor={atrasadas}>{atrasadas === 1 ? 'atrasada' : 'atrasadas'}; nada para hoy</Cifra>}
      {hoy === 0 && atrasadas === 0 && <Nota>Nada para hoy ni atrasado.</Nota>}
      <ul className="in-lista">
        {[...abiertas].sort(porFecha).slice(0, CUANTAS).map((t) => (
          <li key={t.id} className={clasificarSidebar(t) === 'vencidas' ? 'in-atrasada' : undefined}>
            <i style={{ background: colorDe(t) }} />
            <span className="in-corta" title={t.titulo}>{t.titulo}</span>
            <small>{cuando(t)}</small>
          </li>
        ))}
      </ul>
    </>
  )
}

export default function ResumenTareas() {
  return <Vista {...useCarga(pedir)} />
}

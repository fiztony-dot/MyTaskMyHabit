import { getIconColor } from '../../lib/iconColors'
import '../../styles/tareas.css'

const CAT_TEXT_COLOR = 'var(--chip-cat-texto)'

function clasificarFecha(fechaStr, completada) {
  if (!fechaStr || completada) return null
  const [y, m, d] = fechaStr.substring(0, 10).split('-').map(Number)
  const dia = new Date(y, m - 1, d)
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const manana = new Date(hoy); manana.setDate(manana.getDate() + 1)
  if (dia < hoy)                       return 'vencida'
  if (dia.getTime() === hoy.getTime())  return 'hoy'
  if (dia.getTime() === manana.getTime()) return 'manana'
  return 'resto'
}

function formatPillFecha(fechaStr, horaStr, tipo) {
  if (!fechaStr) return ''
  const [, m, d] = fechaStr.substring(0, 10).split('-')
  const fechaShort = `${d}/${m}`
  const hora = horaStr ? horaStr.substring(0, 5) : null
  if (tipo === 'vencida') return hora ? `Vencida ${fechaShort} ${hora}` : `Vencida ${fechaShort}`
  if (tipo === 'hoy')     return hora ? `Hoy ${hora}` : 'Hoy'
  if (tipo === 'manana')  return hora ? `Mañana ${hora}` : 'Mañana'
  return hora ? `${fechaShort} ${hora}` : fechaShort
}

export default function TareaItem({ tarea, catData, onEdit, onToggle, fadingOut }) {
  const cat = catData?.[tarea.categoria_id]
  const tipoFecha = clasificarFecha(tarea.fecha_limite, tarea.esta_completada)
  const pillFechaText = tipoFecha ? formatPillFecha(tarea.fecha_limite, tarea.hora_limite, tipoFecha) : null
  const catColor = cat ? getIconColor(cat.icono) : undefined

  function handleToggle(e) {
    e.stopPropagation()
    onToggle(tarea)
  }

  const pillFechaClass = tipoFecha === 'vencida' ? 'ti-pill ti-pill-vencida'
    : tipoFecha === 'hoy' ? 'ti-pill ti-pill-hoy'
    : 'ti-pill ti-pill-neutro'

  return (
    <div
      className={`ti-item${tarea.esta_completada ? ' completada' : ''}${fadingOut ? ' ti-fading-out' : ''}`}
      onClick={() => onEdit(tarea)}
      style={catColor ? { borderLeftColor: catColor } : undefined}
    >
      <input
        type="checkbox"
        className="ti-check"
        checked={tarea.esta_completada}
        onChange={handleToggle}
        onClick={(e) => e.stopPropagation()}
        aria-label={`${tarea.esta_completada ? 'Desmarcar' : 'Completar'} "${tarea.titulo}"`}
      />

      <span
        className="material-icons ti-cat-icon-left"
        style={{ color: catColor ?? 'var(--color-border)' }}
        title={cat?.titulo ?? ''}
        aria-hidden="true"
      >
        {cat?.icono ?? 'circle'}
      </span>

      <div className="ti-body">
        <p className={`ti-titulo${tarea.esta_completada ? ' completada' : ''}`}>
          {tarea.titulo}
        </p>
        <div className="ti-meta">
          {cat && (
            <span
              className="ti-pill"
              style={{ background: catColor, color: CAT_TEXT_COLOR }}
              aria-label={`Categoría: ${cat.titulo}`}
            >
              {cat.titulo}
            </span>
          )}
          {pillFechaText && (
            <span className={pillFechaClass} aria-label={`Fecha: ${pillFechaText}`}>
              <span className="material-icons" aria-hidden="true">schedule</span>
              {pillFechaText}
            </span>
          )}
          {tarea.pendiente_clasificar && (
            <span className="ti-badge-sin-cat">Sin clasificar</span>
          )}
        </div>
      </div>

      {(tarea.repeticion || tarea.adjuntos_count > 0) && (
        <div className="ti-right">
          {tarea.adjuntos_count > 0 && (
            <span
              className="material-icons ti-adj-icon"
              title={`${tarea.adjuntos_count} adjunto${tarea.adjuntos_count > 1 ? 's' : ''}`}
              aria-hidden="true"
            >
              attach_file
            </span>
          )}
          {tarea.repeticion && (
            <span className="material-icons ti-rep-icon" title="Tarea repetitiva" aria-hidden="true">
              repeat
            </span>
          )}
        </div>
      )}
    </div>
  )
}

import { useState, useEffect, useRef } from 'react'
import { getIconColor } from '../../lib/iconColors'
import { NO_FILL, NO_FILL_FORM } from '../../lib/noFill'
import TimePicker from './TimePicker'
import AdjuntosSection from './AdjuntosSection'
import '../../styles/tareas.css'

const OPCIONES_REPETICION = [
  'Sin repetición',
  'Una vez al día',
  'Una vez a la semana',
  'Una vez al mes',
  'Una vez al año',
]

const FORM_VACIO = {
  titulo: '',
  descripcion: '',
  prioridad: 'MEDIA',
  categoria_id: '',
  fecha_limite: '',
  hora_limite: '',
  repeticion: 'Sin repetición',
  repeticion_fin: '',
  repeticion_veces: '',
}

function tareaToForm(tarea) {
  return {
    titulo: tarea.titulo || '',
    descripcion: tarea.descripcion || '',
    prioridad: tarea.prioridad || 'MEDIA',
    categoria_id: tarea.categoria_id != null ? String(tarea.categoria_id) : '',
    fecha_limite: tarea.fecha_limite ? tarea.fecha_limite.substring(0, 10) : '',
    hora_limite: tarea.hora_limite ? tarea.hora_limite.substring(0, 5) : '',
    repeticion: tarea.repeticion || 'Sin repetición',
    repeticion_fin: tarea.repeticion_fin ? tarea.repeticion_fin.substring(0, 10) : '',
    repeticion_veces: tarea.repeticion_veces != null ? String(tarea.repeticion_veces) : '',
  }
}

function formToBody(form) {
  const tieneRepeticion = form.repeticion !== 'Sin repetición'
  return {
    titulo: form.titulo.trim(),
    descripcion: form.descripcion.trim() || null,
    prioridad: form.prioridad,
    categoria_id: form.categoria_id ? Number(form.categoria_id) : null,
    fecha_limite: form.fecha_limite || null,
    hora_limite: form.fecha_limite && form.hora_limite ? form.hora_limite : null,
    repeticion: form.repeticion,
    repeticion_fin: tieneRepeticion && form.repeticion_fin ? form.repeticion_fin : null,
    repeticion_veces: tieneRepeticion && form.repeticion_veces ? Number(form.repeticion_veces) : null,
  }
}

export default function TareaForm({ tarea, inicial, categorias, onGuardar, onEliminar, onCerrar }) {
  const esEdicion = Boolean(tarea)
  const [form, setForm] = useState(esEdicion ? tareaToForm(tarea) : { ...FORM_VACIO, ...inicial })
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const adjuntosRef = useRef(null)

  useEffect(() => {
    setForm(tarea ? tareaToForm(tarea) : { ...FORM_VACIO, ...inicial })
    setError('')
  }, [tarea, inicial])

  function set(field) {
    return (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.titulo.trim()) { setError('El título es obligatorio.'); return }
    setGuardando(true)
    setError('')
    try {
      const body = formToBody(form)
      // Auto-clasificar: si tenía pendiente_clasificar y el usuario asigna categoría → false
      if (tarea?.pendiente_clasificar && body.categoria_id !== null) {
        body.pendiente_clasificar = false
      }
      const guardada = await onGuardar(body, tarea?.id)
      // Creación: subir los adjuntos pendientes a la tarea recién creada
      if (!esEdicion && adjuntosRef.current?.tienePendientes()) {
        const nuevoId = guardada?.id
        if (nuevoId != null) {
          try {
            await adjuntosRef.current.subirPendientes(nuevoId)
          } catch {
            // La tarea ya se creó; avisamos pero no bloqueamos el cierre
            setError('La tarea se creó, pero algún adjunto no se pudo subir.')
            setGuardando(false)
            return
          }
        }
      }
      onCerrar()
    } catch (err) {
      setError(err.response?.data?.error || 'Error al guardar la tarea.')
    } finally {
      setGuardando(false)
    }
  }

  async function handleEliminar() {
    if (!window.confirm(`¿Eliminar "${tarea.titulo}"?`)) return
    setGuardando(true)
    try {
      await onEliminar(tarea.id)
      onCerrar()
    } catch {
      setError('Error al eliminar la tarea.')
      setGuardando(false)
    }
  }

  function handleOverlayClick(e) {
    if (e.target === e.currentTarget) onCerrar()
  }

  const categoriasActivas = categorias.filter((c) => c.activa !== false)
  const selectedCat = form.categoria_id
    ? categoriasActivas.find((c) => String(c.id) === form.categoria_id)
    : null

  const tieneRepeticion = form.repeticion !== 'Sin repetición'

  return (
    <div className="m-overlay" onClick={handleOverlayClick}>
      <div className="m-panel" role="dialog" aria-modal="true">
        <div className="m-header">
          <h2 className="m-title">{esEdicion ? 'Editar tarea' : 'Nueva tarea'}</h2>
          <button className="m-close" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>

        <form onSubmit={handleSubmit} {...NO_FILL_FORM}>
          <div className="m-field">
            <label className="m-label" htmlFor="tf-titulo">Título *</label>
            <input
              id="tf-titulo" className="m-input" type="text"
              value={form.titulo} onChange={set('titulo')}
              required autoFocus placeholder="¿Qué hay que hacer?"
              {...NO_FILL}
            />
          </div>

          <div className="m-field">
            <label className="m-label" htmlFor="tf-desc">Descripción</label>
            <textarea
              id="tf-desc" className="m-textarea"
              value={form.descripcion} onChange={set('descripcion')}
              placeholder="Detalles opcionales…"
              {...NO_FILL}
            />
          </div>

          <div className="m-row">
            <div className="m-field">
              <label className="m-label" htmlFor="tf-prio">Prioridad</label>
              <select id="tf-prio" className="m-select" value={form.prioridad} onChange={set('prioridad')} {...NO_FILL}>
                <option value="ALTA">🔴 Alta</option>
                <option value="MEDIA">🟡 Media</option>
                <option value="BAJA">🟢 Baja</option>
              </select>
            </div>
            <div className="m-field">
              <label className="m-label" htmlFor="tf-cat">Categoría</label>
              <div className="m-cat-wrap">
                <select id="tf-cat" className="m-select" value={form.categoria_id} onChange={set('categoria_id')} {...NO_FILL}>
                  <option value="">Sin categoría</option>
                  {categoriasActivas.map((c) => (
                    <option key={c.id} value={String(c.id)}>{c.titulo}</option>
                  ))}
                </select>
                {selectedCat?.icono && (
                  <span
                    className="material-icons m-cat-icon-preview"
                    style={{ color: getIconColor(selectedCat.icono) }}
                  >
                    {selectedCat.icono}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="m-row">
            <div className="m-field">
              <label className="m-label" htmlFor="tf-fecha">Fecha límite</label>
              <input
                id="tf-fecha" className="m-input" type="date"
                value={form.fecha_limite} onChange={set('fecha_limite')}
                {...NO_FILL}
              />
            </div>
            <div className="m-field">
              <label className="m-label" htmlFor="tf-hora">
                Hora límite{!form.fecha_limite && <span style={{ color: 'var(--texto-tenue)' }}> (requiere fecha)</span>}
              </label>
              <TimePicker
                id="tf-hora"
                value={form.hora_limite}
                onChange={(val) => setForm((prev) => ({ ...prev, hora_limite: val }))}
                disabled={!form.fecha_limite}
              />
            </div>
          </div>

          {form.hora_limite && !form.fecha_limite && (
            <p className="m-aviso">Hay una hora ({form.hora_limite}) sin día: elige la fecha o la hora no se guardará.</p>
          )}

          <div className="m-field">
            <label className="m-label" htmlFor="tf-rep">Repetición</label>
            <select id="tf-rep" className="m-select" value={form.repeticion} onChange={set('repeticion')} {...NO_FILL}>
              {OPCIONES_REPETICION.map((op) => (
                <option key={op} value={op}>{op}</option>
              ))}
            </select>
          </div>

          {tieneRepeticion && (
            <div className="m-row">
              <div className="m-field">
                <label className="m-label" htmlFor="tf-rep-fin">Fin de repetición</label>
                <input
                  id="tf-rep-fin" className="m-input" type="date"
                  value={form.repeticion_fin} onChange={set('repeticion_fin')}
                  {...NO_FILL}
                />
              </div>
              <div className="m-field">
                <label className="m-label" htmlFor="tf-rep-veces">Máx. repeticiones</label>
                <input
                  id="tf-rep-veces" className="m-input" type="number"
                  min="1" max="999"
                  value={form.repeticion_veces} onChange={set('repeticion_veces')}
                  placeholder="Sin límite"
                  {...NO_FILL}
                />
              </div>
            </div>
          )}

          <AdjuntosSection ref={adjuntosRef} tareaId={esEdicion ? tarea?.id : null} />

          {error && <p style={{ color: 'var(--color-error)', fontSize: '.8125rem', margin: '0 0 .75rem' }}>{error}</p>}

          <div className="m-footer">
            {esEdicion && (
              <button type="button" className="m-btn-danger" onClick={handleEliminar} disabled={guardando}>
                Eliminar
              </button>
            )}
            <button type="button" className="m-btn-secondary" onClick={onCerrar} disabled={guardando}>
              Cancelar
            </button>
            <button type="submit" className="m-btn-primary" disabled={guardando}>
              {guardando ? 'Guardando…' : esEdicion ? 'Guardar cambios' : 'Crear tarea'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

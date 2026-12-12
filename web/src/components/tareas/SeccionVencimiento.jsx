import { useState, useEffect } from 'react'
import TareaItem from './TareaItem'
import '../../styles/tareas.css'

export default function SeccionVencimiento({ config, tareas, catData, onEdit, onToggle, expandirCtrl, fadingIds }) {
  const [open, setOpen] = useState(config.defaultOpen)

  useEffect(() => {
    if (expandirCtrl) setOpen(expandirCtrl.open)
  }, [expandirCtrl])

  if (!tareas || tareas.length === 0) return null

  return (
    <section className="t-section">
      <button
        className="t-section-header"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="t-section-dot" style={{ background: config.color }} aria-hidden="true" />
        <span className="material-icons t-section-mat-icon" aria-hidden="true">
          {config.icono}
        </span>
        <span className="t-section-name">
          {config.label}
        </span>
        <span className="t-section-count">{tareas.length}</span>
        <span className="material-icons t-section-chevron" aria-hidden="true">
          {open ? 'expand_less' : 'expand_more'}
        </span>
      </button>

      {open && tareas.map((t) => (
        <TareaItem
          key={t.id}
          tarea={t}
          catData={catData}
          onEdit={onEdit}
          onToggle={onToggle}
          fadingOut={fadingIds?.has(t.id) ?? false}
        />
      ))}
    </section>
  )
}

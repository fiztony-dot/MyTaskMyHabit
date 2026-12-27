import { useEffect, useRef, useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { PALETAS } from '../../lib/paletas'
import Icono from './Icono'

/** El botón «Tema» de la barra lateral y su panel: paleta del modo claro y modo oscuro. */
export default function PanelTema() {
  const { paleta, oscuro, setPaleta, setOscuro } = useTheme()
  const [abierto, setAbierto] = useState(false)
  const caja = useRef(null)
  const boton = useRef(null)

  useEffect(() => {
    if (!abierto) return
    const fuera = (e) => { if (!caja.current?.contains(e.target)) setAbierto(false) }
    const tecla = (e) => {
      if (e.key !== 'Escape') return
      setAbierto(false)
      boton.current?.focus()
    }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', tecla)
    }
  }, [abierto])

  return (
    <div ref={caja} onBlur={(e) => { if (e.relatedTarget && !caja.current.contains(e.relatedTarget)) setAbierto(false) }}>
      <button
        ref={boton}
        className="rail-global-btn"
        onClick={() => setAbierto((a) => !a)}
        aria-label="Tema"
        aria-expanded={abierto}
        aria-controls="panel-tema"
        title="Tema"
      >
        <Icono nombre={oscuro ? 'temaOscuro' : 'temaClaro'} />
      </button>
      {abierto && (
        <div id="panel-tema" className="tema-panel" role="dialog" aria-label="Tema">
          <p className="tema-titulo">Paleta</p>
          {oscuro && <p className="tema-nota">Las paletas son del modo claro.</p>}
          {PALETAS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="tema-opcion"
              aria-pressed={!oscuro && paleta === p.id}
              disabled={oscuro}
              onClick={() => setPaleta(p.id)}
            >
              <span className="tema-muestra" data-paleta={p.id} aria-hidden="true"><i /><i /><i /><i /></span>
              <span>{p.nombre}</span>
              <span className="tema-marca" aria-hidden="true">{!oscuro && paleta === p.id ? '✓' : ''}</span>
            </button>
          ))}
          <button type="button" role="switch" className="tema-oscuro" aria-checked={oscuro} onClick={() => setOscuro(!oscuro)}>
            <span>Modo oscuro</span>
            <span className="tema-interruptor" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}

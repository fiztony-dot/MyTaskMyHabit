import { semanaActual } from '../../lib/habitos/calculo'
import { etiquetaEstado, textoHoy, textoObjetivoCumplido, textoProgreso } from '../../lib/habitos/textos'
import { formatear } from '../../lib/habitos/fechas'
import { racha, tanto } from './comun'

export default function TarjetaHabito({ dato, onAbrir }) {
  const { habito, actual, critico, hoyEstado } = dato
  const logrado = textoObjetivoCumplido(dato)
  const avance = actual.objetivo > 0 ? Math.min(actual.progreso / actual.objetivo, 1) : 0

  return (
    <li>
      <button className={`hb-habito${critico ? ' hb-habito--critico' : ''}`} onClick={onAbrir}>
        <span className="hb-linea">
          <span className={`hb-celda hb-${hoyEstado}`} aria-hidden="true" />
          <strong className="hb-nombre" title={habito.nombre}>{habito.nombre}</strong>
          {critico && <span className="hb-etiqueta"><span className="material-icons" aria-hidden="true">warning</span>Crítico</span>}
          {habito.pausado && <span className="hb-etiqueta hb-etiqueta--pausa">En pausa</span>}
          <span className="hb-pct" title="Cumplimiento en el rango">{tanto(dato.pct)}</span>
        </span>
        <span className="hb-linea">
          <span className="hb-hoy">{textoHoy(dato)}</span>
          {logrado && <span className="hb-logrado">{logrado}</span>}
        </span>
        <span className="hb-nota">{textoProgreso(dato)}</span>
        <span className="hb-progreso"><span style={{ width: `${avance * 100}%` }} /></span>
        <span className="hb-linea hb-pie">
          <span>Racha {racha(habito, dato.racha.actual)} · mejor {dato.racha.mejor}</span>
          <span className="hb-semana">
            {semanaActual(dato).map(({ fecha, estado }) => {
              const texto = `${formatear(fecha, { weekday: 'short', day: 'numeric' })}: ${etiquetaEstado(habito, estado)}`
              return <span key={fecha} className={`hb-celda hb-${estado}`} role="img" aria-label={texto} title={texto} />
            })}
          </span>
        </span>
      </button>
    </li>
  )
}

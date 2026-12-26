import { Link } from 'react-router-dom'
import { semanaActual } from '../../lib/habitos/calculo'
import { diaSemana } from '../../lib/habitos/fechas'
import { lineaTarjeta, textoDia, textoHoy, textoObjetivoCumplido } from '../../lib/habitos/textos'
import { racha, tanto } from './comun'

export default function TarjetaHabito({ dato, totalTareas, enlace }) {
  const { habito, actual, critico, hoyEstado } = dato
  const logrado = textoObjetivoCumplido(dato)
  const linea = lineaTarjeta(dato, totalTareas)
  const avance = actual.objetivo > 0 ? Math.min(actual.progreso / actual.objetivo, 1) : 0

  return (
    <li>
      <Link className={`hb-habito${critico ? ' hb-habito--critico' : ''}`} to={enlace}>
        <span className="hb-linea">
          <span className={`hb-celda hb-${hoyEstado}`} aria-hidden="true" />
          <span className="hb-oculto">Ver estadísticas de </span>
          <strong className="hb-nombre" title={habito.nombre}>{habito.nombre}</strong>
          {critico && <span className="hb-etiqueta"><span className="material-icons" aria-hidden="true">warning</span>Crítico</span>}
          {habito.pausado && <span className="hb-etiqueta hb-etiqueta--pausa">En pausa</span>}
          <span className="hb-pct" title="Cumplimiento en el rango">{tanto(dato.pct)}</span>
        </span>
        <span className="hb-linea">
          <span className="hb-hoy">{textoHoy(dato)}</span>
          {logrado && <span className="hb-logrado">{logrado}</span>}
        </span>
        {linea && <span className="hb-nota">{linea}</span>}
        <span className="hb-progreso"><span style={{ width: `${avance * 100}%` }} /></span>
        <span className="hb-linea hb-pie">
          <span>Racha {racha(habito, dato.racha.actual)} · mejor {dato.racha.mejor}</span>
          <span className="hb-semana">
            {semanaActual(dato).map(({ fecha, estado }) => {
              const texto = textoDia(dato, fecha, estado)
              return (
                <span key={fecha} className="hb-dia" role="img" aria-label={texto} title={texto}>
                  <span className={`hb-celda hb-${estado}`} />
                  <span aria-hidden="true">{'LMXJVSD'[diaSemana(fecha) - 1]}</span>
                </span>
              )
            })}
          </span>
        </span>
      </Link>
    </li>
  )
}

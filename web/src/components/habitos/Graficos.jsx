import { diaSemana, formatear, lunes, rango, sumarDias, inicioMes, finMes, maxF } from '../../lib/habitos/fechas'
import { estadoDia } from '../../lib/habitos/calculo'
import { etiquetaEstado, leyendaDe } from '../../lib/habitos/textos'
import { numero } from './comun'

function Celda({ ctx, fecha, conNumero }) {
  const estado = estadoDia(ctx, fecha)
  const registro = ctx.registros.get(fecha)
  const valor = ctx.habito.tipo_objetivo === 'CUANTITATIVO' ? registro?.valor_progreso
    : ctx.habito.tipo_objetivo === 'LIMITE_MAXIMO' ? registro?.valor_decimal : undefined
  const texto = `${formatear(fecha)}: ${etiquetaEstado(ctx.habito, estado)}${valor != null ? ` (${numero(valor)})` : ''}`
  return (
    <span className={`hb-celda hb-${estado}`} title={texto} aria-label={texto} role="img">
      {conNumero ? +fecha.slice(8) : null}
    </span>
  )
}

export function CalendarioMes({ ctx, mes }) {
  const dias = rango(mes, finMes(mes))
  return (
    <div className="hb-mes">
      {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => <span key={d} className="hb-mes-cabecera">{d}</span>)}
      {Array.from({ length: diaSemana(mes) - 1 }, (_, i) => <span key={`h${i}`} />)}
      {dias.map((f) => <Celda key={f} ctx={ctx} fecha={f} conNumero />)}
    </div>
  )
}

/** Mapa de calor: una columna por semana, de lunes a domingo. */
export function MapaAnual({ ctx, desde }) {
  const inicio = lunes(maxF(sumarDias(ctx.hoy, -364), inicioMes(desde)))
  const dias = rango(inicio, ctx.hoy)
  return (
    <div className="hb-scroll-x" ref={(el) => { if (el) el.scrollLeft = el.scrollWidth }}>
      <div className="hb-anual">
        {dias.map((f) => <Celda key={f} ctx={ctx} fecha={f} />)}
      </div>
    </div>
  )
}

export function Leyenda({ habito }) {
  return (
    <ul className="hb-leyenda">
      {leyendaDe(habito).map((e) => <li key={e}><span className={`hb-celda hb-${e}`} />{etiquetaEstado(habito, e)}</li>)}
    </ul>
  )
}

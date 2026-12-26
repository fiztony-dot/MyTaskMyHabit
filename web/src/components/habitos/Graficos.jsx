import { diaSemana, formatear, lunes, rango, sumarDias, inicioMes, finMes, maxF } from '../../lib/habitos/fechas'
import { estadoDia } from '../../lib/habitos/calculo'
import { etiquetaEstado, leyendaDe } from '../../lib/habitos/textos'
import { numero } from './comun'

/** Barras de una sola serie, con línea opcional de objetivo y tabla de datos. */
export function Barras({ datos, objetivo, titulo, maximo, formato = numero }) {
  if (datos.length === 0) return <p className="hb-vacio-mini">Sin periodos cerrados en este rango.</p>
  const max = maximo ?? (Math.max(objetivo ?? 0, ...datos.map((d) => d.valor)) || 1)
  const paso = 24
  const alto = 120
  const ancho = Math.max(datos.length * paso, 240)
  const y = (v) => alto - (v / max) * (alto - 8)
  const cada = Math.ceil(datos.length / 6)

  return (
    <figure className="hb-grafico">
      <figcaption>{titulo} · escala de 0 a {formato(max)}</figcaption>
      <div className="hb-scroll-x" ref={(el) => { if (el) el.scrollLeft = el.scrollWidth }}>
        <svg width={ancho} height={alto + 18} role="img" aria-label={titulo}>
          <line className="hb-eje" x1="0" x2={ancho} y1={alto} y2={alto} />
          {datos.map((d, i) => {
            const h = alto - y(d.valor)
            const x = i * paso + 4
            const r = Math.min(4, h)
            return (
              <g key={d.clave}>
                {h > 0 && (
                  <path className="hb-barra"
                    d={`M${x},${alto}V${y(d.valor) + r}q0,${-r} ${r},${-r}h${16 - 2 * r}q${r},0 ${r},${r}V${alto}Z`} />
                )}
                <rect x={i * paso} y="0" width={paso} height={alto} fill="transparent">
                  <title>{`${d.etiqueta}: ${formato(d.valor)}`}</title>
                </rect>
                {i % cada === 0 && <text className="hb-eje-texto" x={x} y={alto + 13}>{d.corta}</text>}
              </g>
            )
          })}
          {objetivo != null && <line className="hb-objetivo" x1="0" x2={ancho} y1={y(objetivo)} y2={y(objetivo)} />}
        </svg>
      </div>
      {objetivo != null && <p className="hb-nota">Línea discontinua: objetivo {formato(objetivo)}</p>}
      <details>
        <summary>Ver datos</summary>
        <table className="hb-tabla">
          <tbody>
            {[...datos].reverse().map((d) => <tr key={d.clave}><th>{d.etiqueta}</th><td>{formato(d.valor)}</td></tr>)}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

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

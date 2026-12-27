// «Máximo al mes»: lo consumido frente al límite, una barra por mes. Aquí menos es mejor.
import { formatear } from '../../lib/habitos/fechas'
import { numero } from '../../lib/habitos/textos'
import { MESES } from '../../lib/habitos/panel'

const largo = (m) => formatear(m, { month: 'long', year: 'numeric' })
const corto = (m) => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`

const texto = (m, unidad) => `${largo(m.clave)}${m.enCurso ? ' (en curso)' : ''}: ${m.consumido == null
  ? 'sin datos o en pausa'
  : `${numero(m.consumido)} de ${numero(m.limite)} ${unidad ?? ''} como máximo${m.superado ? ', superado' : ''}`}`

const escala = (meses) => Math.max(...meses.map((m) => Math.max(m.consumido ?? 0, m.limite ?? 0))) || 1

function Columna({ m, max, alto, unidad, conValor }) {
  if (m.consumido == null) return <i className="hb-max hb-rayado" title={texto(m, unidad)} />
  const barra = Math.max(m.consumido > 0 ? 2 : 0, Math.round((m.consumido / max) * alto))
  return (
    <i className="hb-max" title={texto(m, unidad)}>
      <b className={m.superado ? 'hb-max--superado' : undefined} style={{ height: `${barra}px` }} />
      {conValor && <em style={{ bottom: `${barra + 1}px` }}>{numero(m.consumido)}</em>}
      <s style={{ bottom: `${Math.round((m.limite / max) * alto)}px` }} />
    </i>
  )
}

export function MiniMaximo({ meses, unidad }) {
  const max = escala(meses)
  return (
    <>
      <span className="hb-mini-max" role="img" aria-label={meses.map((m) => texto(m, unidad)).join('; ')}>
        {meses.map((m) => <Columna key={m.clave} m={m} max={max} alto={34} unidad={unidad} />)}
      </span>
      <span className="hb-mini-rotulos"><span>{corto(meses[0].clave)}</span><span>{corto(meses.at(-1).clave)}</span></span>
    </>
  )
}

export function MesAMesMaximo({ meses, unidad }) {
  const max = escala(meses)
  const conValor = meses.length <= 24
  return (
    <section className="hb-caja">
      <h3>Mes a mes <small>· consumido{unidad ? ` (${unidad})` : ''} · línea punteada = límite · rojo = superado · el último mes está en curso</small></h3>
      <div className={`hb-max-grafica${meses.length > 24 ? ' hb-max-grafica--densa' : ''}`} role="img" aria-label={meses.map((m) => texto(m, unidad)).join('; ')}>
        {meses.map((m) => (
          <div key={m.clave} className={m.enCurso ? 'hb-max-curso' : undefined}>
            <Columna m={m} max={max} alto={118} unidad={unidad} conValor={conValor} />
          </div>
        ))}
      </div>
      <div className="hb-mini-rotulos"><span>{largo(meses[0].clave)}</span><span>{largo(meses.at(-1).clave)}</span></div>
    </section>
  )
}

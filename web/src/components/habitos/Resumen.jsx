import { COMPARA, flecha, sentido, signo, tanto } from '../../lib/habitos/panel'
import { BotonCalculo } from './Calculo'

export const Variacion = ({ puntos, pausado }) => (
  <span className={`hb-var hb-var--${sentido(puntos) || 'igual'}`}>{pausado ? 'En pausa' : puntos == null ? '—' : `${flecha(puntos)}\u00a0pts`}</span>
)

function Kpi({ etiqueta, valor, nota, tono, children }) {
  return (
    <div className="hb-caja hb-kpi">
      <div className="hb-kpi-l">{etiqueta}</div>
      <div className="hb-kpi-v">{valor}</div>
      <div className={`hb-kpi-n${tono ? ` hb-var--${tono}` : ''}`}>{nota}</div>
      {children}
    </div>
  )
}

function Cambios({ titulo, tono, lista, frase, onHabito }) {
  return (
    <div className="hb-caja">
      <h3><span className={`hb-var--${tono}`}>{titulo}</span> <small>· {frase}</small></h3>
      {/* Alto fijo: el bloque no cambia de tamaño con el rango; si hay más filas, se desplaza dentro */}
      <div className="hb-cambios-lista">
        {lista.length === 0 ? <p className="hb-nota">Ninguno</p> : lista.map((f) => (
          <button key={f.id} className="hb-cambio" title={f.nombre} onClick={() => onHabito(f.id)}>
            <span className="hb-corta">{f.nombre}</span><strong className={`hb-var--${tono}`}>{signo(f.variacion.puntos)}{'\u00a0'}pts</strong>
          </button>
        ))}
      </div>
    </div>
  )
}

export default function Resumen({ rango, kpis, lista, categorias, onHabito, onCategoria, onCalculo }) {
  const c = COMPARA[rango]
  const { cambio } = kpis
  const puntos = cambio.puntos == null ? '—' : `${flecha(cambio.puntos).replace(' ', '\u00a0')}\u00a0pts`
  return (
    <>
      <div className="hb-kpis">
        <Kpi etiqueta="Cumplimiento global" valor={tanto(kpis.general)} nota={`${puntos} · ${c.frase}`} tono={sentido(cambio.puntos)}>
          <BotonCalculo de="cumplimiento global" onClick={() => onCalculo({ tipo: 'global' })} />
        </Kpi>
        <Kpi etiqueta="Hábitos activos" valor={kpis.activos} nota={`de ${kpis.total}`} />
        <Kpi etiqueta="En pausa" valor={kpis.enPausa} nota="fuera de la variación" />
        <Kpi etiqueta="Suben" valor={kpis.suben.length} nota={c.frase} tono="sube" />
        <Kpi etiqueta="Bajan" valor={kpis.bajan.length} nota={c.frase} tono="baja" />
      </div>

      <div className="hb-dos">
        <section className="hb-caja">
          <div className="hb-titulo"><h2>Ranking de hábitos</h2><span className="hb-nota">Cumplimiento del rango · flecha: {c.frase}</span></div>
          <div className="hb-leyenda">
            {categorias.map((k) => <span key={k.id ?? 'sin'} style={{ '--c': k.color }}><i className="hb-punto" />{k.nombre}</span>)}
          </div>
          {lista.map((f) => (
            <button key={f.id} className={`hb-rank${f.pausado ? ' hb-tenue' : ''}`} style={{ '--c': f.color }} onClick={() => onHabito(f.id)}>
              <i className="hb-punto" />
              <span className="hb-corta" title={f.nombre}>{f.nombre}</span>
              {f.sinDatos
                ? <span className="hb-nota">sin periodos cerrados en este rango</span>
                : <span className="hb-pista"><b style={{ width: `${Math.min(f.pct * 100, 100)}%` }} /></span>}
              <strong>{tanto(f.pct)}</strong>
              <Variacion puntos={f.variacion.puntos} pausado={f.pausado} />
            </button>
          ))}
        </section>

        <div className="hb-columna">
          <div className="hb-categorias">
            {categorias.map((k) => (
              <div key={k.id ?? 'sin'} className="hb-caja hb-categoria" style={{ '--c': k.color }}>
                <button type="button" className="hb-cubre" aria-label={`Ver los hábitos de ${k.nombre}`} onClick={() => onCategoria(k.id)} />
                <span className="hb-categoria-t"><b>{k.nombre}</b><span>{k.n} {k.n === 1 ? 'hábito' : 'hábitos'}</span></span>
                <span className="hb-categoria-v"><span>{tanto(k.pct)}</span><Variacion puntos={k.variacion.puntos} />
                  <BotonCalculo de={k.nombre} corto onClick={() => onCalculo({ tipo: 'categoria', id: k.id })} /></span>
                <span className="hb-categoria-b" role="img" aria-label={`Por mes: ${k.meses.filter((m) => m.valor != null).map((m) => `${m.l} ${tanto(m.valor)}`).join(', ') || 'sin datos'}`}>
                  {k.meses.map((m) => <i key={m.l} title={`${m.l}: ${tanto(m.valor)}`} className={m.valor == null ? 'hb-rayado' : undefined} style={m.valor == null ? undefined : { height: `${Math.max(2, Math.round(m.valor * 34))}px` }} />)}
                </span>
              </div>
            ))}
          </div>
          <div className="hb-cambios">
            <Cambios titulo="▲ Suben" tono="sube" lista={kpis.suben} frase={c.frase} onHabito={onHabito} />
            <Cambios titulo="▼ Bajan" tono="baja" lista={kpis.bajan} frase={c.frase} onHabito={onHabito} />
          </div>
          <p className="hb-caja hb-franja">
            {(rango === '12m' || rango === 'todo') && <><b>En el rango</b> {tanto(kpis.general)} · </>}
            <b>{c.tramo}</b> {tanto(cambio.actual)} frente a {tanto(cambio.anterior)} en {c.anterior}{' '}
            <b className={`hb-var--${sentido(cambio.puntos) || 'igual'}`}>({cambio.puntos == null ? '—' : `${signo(cambio.puntos)}\u00a0pts`})</b> · cumplimiento global ponderado
          </p>
        </div>
      </div>
    </>
  )
}

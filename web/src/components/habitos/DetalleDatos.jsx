// El detalle del hábito: cumplimiento por tarea, valores diarios y cantidades sumadas.
import { useCallback } from 'react'
import { formatear } from '../../lib/habitos/fechas'
import { numero } from '../../lib/habitos/textos'
import { etiquetaPeriodo, tanto } from '../../lib/habitos/panel'

/** Barras de una serie, con el valor encima cuando son pocas y el objetivo como línea punteada. */
function Serie({ datos, objetivo, titulo }) {
  const max = Math.max(objetivo ?? 0, ...datos.map((x) => x.valor)) || 1
  const conValor = datos.length <= 31
  const alto = (v) => Math.round((v / max) * 100)
  // Si no cabe, se ve primero lo más reciente
  const alFinal = useCallback((el) => { if (el) el.scrollLeft = el.scrollWidth }, [datos.length])
  return (
    <>
      <div className={`hb-serie${conValor ? '' : ' hb-serie--densa'}`} ref={alFinal} tabIndex={0} role="img"
        aria-label={`${titulo}${objetivo != null ? `, objetivo ${numero(objetivo)}` : ''}`}>
        <div>
          {datos.map((x) => (
            <span key={x.clave} title={`${x.etiqueta}: ${numero(x.valor)}`}>
              <small>{conValor ? numero(x.valor) : ''}</small>
              <i style={{ height: `${x.valor > 0 ? Math.max(2, alto(x.valor)) : 0}px` }} />
            </span>
          ))}
          {objetivo != null && <s style={{ bottom: `${alto(objetivo)}px` }} />}
        </div>
      </div>
      <div className="hb-mini-rotulos"><span>{datos[0].etiqueta}</span><span>{datos.at(-1).etiqueta}</span></div>
      <div className="hb-oculto">
        <table>
          <caption>{titulo}</caption>
          <tbody>{datos.map((x) => <tr key={x.clave}><th scope="row">{x.etiqueta}</th><td>{numero(x.valor)}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  )
}

export default function DetalleDatos({ datos, unidad, color }) {
  const { tareas, valores, cantidades } = datos
  const u = unidad ?? 'cantidad'
  return (
    <section className="hb-caja hb-detalle" style={{ '--c': color }} aria-label="Detalle">
      <h2>Detalle</h2>
      {tareas && (
        <div>
          <h3>Cumplimiento por tarea</h3>
          <ul className="hb-tareas">
            {tareas.map((t) => (
              <li key={t.id}>
                <span className="hb-corta" title={t.nombre}>{t.nombre}</span>
                <strong>{t.dias ? tanto(t.hechos / t.dias) : '—'}</strong>
                <span className="hb-pista"><b style={{ width: `${t.dias ? (t.hechos / t.dias) * 100 : 0}%` }} /></span>
                <small>{t.dias ? `${t.hechos} de ${t.dias} días registrados` : 'Sin registros'}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
      {valores && (
        <div>
          <h3>Valores diarios <small>· {u}{valores.objetivo != null && ` · línea punteada = objetivo (${numero(valores.objetivo)})`}</small></h3>
          {valores.dias.length === 0 ? <p className="hb-nota">Sin días en este rango.</p> : (
            <Serie titulo={`Valores diarios (${u})`} objetivo={valores.objetivo}
              datos={valores.dias.map((x) => ({ clave: x.fecha, etiqueta: formatear(x.fecha), valor: x.valor }))} />
          )}
        </div>
      )}
      {cantidades && (
        <div>
          <h3>Cantidades sumadas <small>· por {cantidades.unidad} · total del rango: {numero(cantidades.total)} {u}</small></h3>
          {cantidades.periodos.length === 0 ? <p className="hb-nota">Sin días en este rango.</p> : (
            <Serie titulo={`Cantidad por ${cantidades.unidad} (${u})`}
              datos={cantidades.periodos.map((p) => ({ clave: p.clave, etiqueta: `${etiquetaPeriodo(cantidades.unidad, p.clave)}${p.parcial ? ' (parcial)' : ''}`, valor: p.total }))} />
          )}
        </div>
      )}
    </section>
  )
}

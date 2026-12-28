import { useEffect, useRef } from 'react'
import { calculoHabito, calculoPonderado, decimal } from '../../lib/habitos/detalleCalculo'
import { formatear } from '../../lib/habitos/fechas'
import { fraseObjetivo } from '../../lib/habitos/panel'

export const BotonCalculo = ({ de, onClick, corto }) => (
  <button type="button" className={corto ? 'hb-info' : 'hb-enlace'} onClick={onClick} aria-haspopup="dialog"
    aria-label={`Cómo se calcula: ${de}`} title="Cómo se calcula">
    {corto ? <span aria-hidden="true">i</span> : 'Cómo se calcula'}
  </button>
)

const pc = (n) => (n == null ? '—' : `${n} %`)

function Final({ pasos, pct }) {
  return <p className="hb-calculo-final">{pasos} <strong>{pc(pct)}</strong></p>
}

function Ponderado({ x, grupos }) {
  const total = x.pesoTotal
  const tabla = grupos.map((g) => ({ ...g, filas: x.filas.filter((f) => !g.ids || g.ids.has(f.id)) })).filter((g) => g.filas.length)
  return (
    <>
      <p>Media ponderada: <b>% = Σ(% hábito × peso) ÷ Σ peso</b>, donde <b>peso = min(días efectivos, 180) × dificultad</b>.</p>
      <p className="hb-nota">El % de cada hábito es el del rango elegido. El peso usa toda su vida (sin los días en pausa), y un hábito en pausa lo va perdiendo hasta quedar en 0 a los 180 días.</p>
      {x.filas.length > 0 && (
        <table className="hb-calculo-tabla">
          <thead><tr><th scope="col">Hábito</th><th scope="col">%</th><th scope="col">Dif.</th><th scope="col">Peso</th><th scope="col">% s/tot</th><th scope="col">% × Peso</th></tr></thead>
          {tabla.map((g) => {
            const peso = g.filas.reduce((t, f) => t + f.peso, 0)
            const producto = g.filas.reduce((t, f) => t + f.producto, 0)
            return (
              <tbody key={g.nombre}>
                {grupos.length > 1 && (
                  <tr className="hb-calculo-grupo"><th scope="rowgroup" colSpan={3}>{g.nombre}</th><td>{peso}</td><td>{decimal(producto / total, 1)} pp</td><td>{producto}</td></tr>
                )}
                {g.filas.map((f) => (
                  <tr key={f.id}>
                    <th scope="row">
                      {f.nombre}
                      {f.diasEnPausa != null && <small>En pausa {f.diasEnPausa} días: peso reducido de {f.base} a {f.peso}</small>}
                      {f.sinPeriodos && <small>Todos sus periodos están en pausa: cuenta como 0 %, como en el móvil</small>}
                    </th>
                    <td>{f.pct} %</td><td>{f.dificultad}</td><td>{f.peso}</td><td>{decimal(f.sobreTotal, 1)} pp</td><td>{f.producto}</td>
                  </tr>
                ))}
              </tbody>
            )
          })}
          <tfoot><tr><th scope="row" colSpan={3}>Total</th><td>{total}</td><td>{decimal(x.suma / total, 1)} pp</td><td>{x.suma}</td></tr></tfoot>
        </table>
      )}
      {x.fuera.length > 0 && <p className="hb-nota">No cuentan: {x.fuera.map((f) => `${f.nombre} (${f.motivo})`).join('; ')}.</p>}
      {x.sinCifra.length > 0 && (
        <div className="hb-nota">
          <p>Sin periodos cerrados en este rango: no cuentan en el promedio</p>
          <ul>{x.sinCifra.map((f) => <li key={f.id}>{f.nombre}</li>)}</ul>
        </div>
      )}
      {x.media == null ? <p>Ningún hábito tiene cifra en este rango: el % es «—».</p>
        : <Final pasos={`${x.suma} ÷ ${total} = ${decimal(x.media)} % →`} pct={x.pct} />}
    </>
  )
}

function Periodos({ x, filas }) {
  const cuanto = (f) => (x.limite ? `${decimal(f.hecho)} de ${decimal(f.objetivo)} ${x.unidad} de límite` : `${decimal(f.hecho)} de ${decimal(f.objetivo)} ${x.unidad}`)
  return (
    <table className="hb-calculo-tabla">
      <thead><tr><th scope="col">{x.uno[0].toUpperCase() + x.uno.slice(1)}</th><th scope="col">{x.limite ? 'Consumido' : 'Cumplido de objetivo'}</th><th scope="col">Vale</th></tr></thead>
      <tbody>
        {filas.map((f) => <tr key={f.inicio}><th scope="row">{f.nombre}</th><td>{cuanto(f)}</td><td>{decimal(f.vale * 100, 1)} %</td></tr>)}
      </tbody>
    </table>
  )
}

function Habito({ x, habito }) {
  const p = x.peso
  return (
    <>
      <h3>Desglose de cumplimiento</h3>
      <p>{fraseObjetivo(habito)}.</p>
      <ul>{x.reglas.map((r) => <li key={r}>{r}</li>)}</ul>
      {x.sinTope && <p>Por eso puede salir 100 % con {x.varios} por debajo del objetivo: lo que sobra en unos compensa lo que falta en otros, y el total se corta en 100 %.</p>}
      {x.pct == null ? (
        <p><b>{x.nuevo
          ? 'Todavía no ha cerrado ningún periodo, así que no hay cifra ni cuenta en los promedios. La tendrá cuando termine el primero.'
          : 'No tiene periodos cerrados en este rango, así que no hay cifra ni cuenta en los promedios. Prueba con un rango más amplio.'}</b></p>
      ) : x.n === 0 ? <p>Todos sus periodos están en pausa: cuenta como 0 %, como en el móvil.</p> : (
        <>
          <p className="hb-nota">{x.n} {x.n === 1 ? x.uno : x.varios} del {formatear(x.desde)} al {formatear(x.hasta)}{x.grupos && ' · pulsa un mes para ver sus días'}.</p>
          {x.grupos ? x.grupos.map((g) => (
            <details key={g.clave}>
              <summary>
                <span>{g.nombre}</span>
                <span>{x.binario ? `${g.cumplidos} de ${g.filas.length} días completados` : `suma ${decimal(g.suma)} en ${g.filas.length} ${g.filas.length === 1 ? 'día' : 'días'}`}</span>
              </summary>
              <Periodos x={x} filas={g.filas} />
            </details>
          )) : <Periodos x={x} filas={x.filas} />}
          <Final
            pasos={x.binario
              ? `${x.cumplidos} de ${x.n} ${x.varios} ${x.varios === 'semanas' ? 'completadas' : 'completados'} al 100 % = ${decimal(x.media)} % →`
              : `Suma ${decimal(x.suma)} ÷ ${x.n} ${x.n === 1 ? x.uno : x.varios} = media ${decimal(x.media)} % →`}
            pct={x.pct}
          />
          {x.media > 100 && <p className="hb-nota">La media pasa de 100 %: la cifra se queda en el tope.</p>}
        </>
      )}
      <h3>Parámetros del cálculo <small>· su peso en el % general</small></h3>
      <dl className="hb-calculo-peso">
        <dt>Días desde inicio</dt><dd>{p.desdeInicio}</dd>
        {p.pausados > 0 && <><dt>Días pausados</dt><dd>− {p.pausados}</dd></>}
        <dt>Días de vida efectivos</dt><dd>{p.efectivos}</dd>
        <dt>Días efectivos con tope</dt><dd>{p.conTope}{p.efectivos > 180 ? ' (tope)' : ''}</dd>
        <dt>Dificultad</dt><dd>{p.dificultad} / 5</dd>
        <dt>Peso</dt>
        <dd>{p.fila ? `${p.conTope} × ${p.dificultad} = ${p.fila.base}${p.fila.diasEnPausa != null ? `, reducido a ${p.fila.peso} por ${p.fila.diasEnPausa} días en pausa` : ''}` : 'no cuenta'}</dd>
        <dt>Contribución al % general</dt><dd>{p.contribucion == null ? '—' : `${decimal(p.contribucion, 1)} pp (peso total ${p.pesoTotal})`}</dd>
      </dl>
    </>
  )
}

/** Panel modal. [que]: { tipo: 'global' | 'categoria' | 'habito', id } */
export default function Calculo({ que, datos, categorias, rangoTexto, hoy, onCerrar }) {
  const caja = useRef(null)
  useEffect(() => { if (!caja.current.open) caja.current.showModal() }, [])
  // close() devuelve el foco al control que abrió el panel
  const cerrar = () => caja.current.close()
  const conocidas = new Set(categorias.map((c) => c.id))
  const deCategoria = (id) => datos.filter((d) => (id == null ? !conocidas.has(d.habito.categoria_id) : d.habito.categoria_id === id))
  let titulo
  let cuerpo
  if (que.tipo === 'habito') {
    const d = datos.find((x) => x.habito.id === que.id)
    titulo = d.habito.nombre
    cuerpo = <Habito x={calculoHabito(d, datos, hoy)} habito={d.habito} />
  } else if (que.tipo === 'categoria') {
    titulo = `Desglose del % de ${categorias.find((c) => c.id === que.id)?.nombre ?? 'Sin categoría'}`
    cuerpo = <Ponderado x={calculoPonderado(deCategoria(que.id), hoy)} grupos={[{ nombre: titulo }]} />
  } else {
    titulo = 'Desglose del % general'
    const grupos = [...categorias, { id: null, nombre: 'Sin categoría' }]
      .map((c) => ({ nombre: c.nombre, ids: new Set(deCategoria(c.id).map((d) => d.habito.id)) }))
    cuerpo = <Ponderado x={calculoPonderado(datos, hoy)} grupos={grupos} />
  }
  return (
    <dialog ref={caja} className="hb-calculo" aria-labelledby="hb-calculo-titulo" onClose={onCerrar}
      onClick={(e) => { if (e.target === e.currentTarget) cerrar() }}>
      <div className="hb-calculo-hoja">
        <header>
          <div>
            <h2 id="hb-calculo-titulo">{titulo}</h2>
            <p className="hb-nota">Cómo se calcula · {rangoTexto}</p>
          </div>
          <button type="button" className="hb-boton" onClick={cerrar}>Cerrar</button>
        </header>
        <div className="hb-calculo-cuerpo" tabIndex={0}>{cuerpo}</div>
      </div>
    </dialog>
  )
}

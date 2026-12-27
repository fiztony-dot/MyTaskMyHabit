import { useEffect, useRef } from 'react'
import { formatear } from '../../lib/habitos/fechas'
import { historialDeHabito } from '../../lib/habitos/porHabito'
import {
  COMPARA, datosDetalle, detalle, esMaximoMensual, etiquetaPeriodo, mesesDeMaximo, resumenMaximo, sentido, signo, tanto,
  tendenciaDe, textoCelda, textoObjetivo,
} from '../../lib/habitos/panel'
import { numero } from '../../lib/habitos/textos'
import DetalleDatos from './DetalleDatos'
import { MesAMesMaximo } from './Maximo'

const CELDA = { '30d': 26, '90d': 18, '12m': 11, todo: 11 }

const rotulo = (unidad, c) => (unidad === 'mes' ? etiquetaPeriodo(unidad, c) : formatear(c))

function Grafica({ x }) {
  const { periodos, suelo, unidad } = x
  const conValor = periodos.length <= 13
  const altura = (v) => `${Math.max(3, Math.round(Math.max(0, (v - suelo) / (1 - suelo)) * 118))}px`
  return (
    <section className="hb-caja">
      <h3>{unidad === 'mes' ? 'Mes a mes' : 'Semana a semana'} <small>· línea punteada = objetivo (100 %) · la escala empieza en {suelo * 100} %</small></h3>
      {periodos.length === 0 ? <p className="hb-nota">Todavía no hay {unidad === 'mes' ? 'meses' : 'semanas'} completas en el rango.</p> : (
        <>
          <div className={`hb-grafica${periodos.length > 20 ? ' hb-grafica--densa' : ''}`}>
            {periodos.map((p) => (
              <div key={p.clave} title={`${etiquetaPeriodo(unidad, p.clave)}: ${p.valor == null ? 'sin datos o en pausa' : tanto(p.valor)}`}>
                <span>{conValor && p.valor != null ? Math.round(p.valor * 100) : ''}</span>
                {p.valor == null ? <i className="hb-rayado" /> : <i className={p.cumplido ? 'hb-cumplida' : 'hb-no'} style={{ height: altura(p.valor) }} />}
              </div>
            ))}
          </div>
          <div className="hb-mini-rotulos">
            <span>{rotulo(unidad, periodos[0].clave)}</span><span>{rotulo(unidad, periodos.at(-1).clave)}</span>
          </div>
          <table className="hb-oculto">
            <caption>Cumplimiento por {unidad}</caption>
            <tbody>{periodos.map((p) => <tr key={p.clave}><th scope="row">{etiquetaPeriodo(unidad, p.clave)}</th><td>{p.valor == null ? 'sin datos o en pausa' : tanto(p.valor)}</td></tr>)}</tbody>
          </table>
        </>
      )}
    </section>
  )
}

function Calor({ x, rango, nombre }) {
  const { celdas, semanas, meses } = x.calor
  const lado = CELDA[rango]
  const caja = useRef(null)
  // Si no cabe, se ve primero lo más reciente
  useEffect(() => { if (caja.current) caja.current.scrollLeft = caja.current.scrollWidth }, [rango, nombre])
  const unidad = x.unidad === 'mes' ? 'mes' : 'semana'
  const cuenta = (e) => celdas.filter((c) => c.estado === e).length
  return (
    <section className="hb-caja">
      <h3>Mapa de calor <small>· cada celda es un día; el color dice cómo acabó su {unidad}</small></h3>
      <div className="hb-calor" ref={caja} tabIndex={0} role="img"
        aria-label={`Mapa de calor de ${nombre}: ${cuenta('cumplida')} días con actividad en periodos cumplidos, ${cuenta('no')} en periodos no cumplidos, ${cuenta('sin')} sin actividad y ${cuenta('pausa')} en pausa`}>
        <div className="hb-calor-meses" style={{ width: `${semanas * (lado + 2)}px` }}>
          {meses.map((m) => <span key={m.semana} style={{ left: `${m.semana * (lado + 2)}px` }}>{m.texto}</span>)}
        </div>
        <div className="hb-calor-rejilla" style={{ '--lado': `${lado}px` }}>
          {celdas.map((c) => <i key={c.fecha} className={`hb-celda--${c.estado}${c.estado === 'pausa' ? ' hb-rayado' : ''}`} title={`${formatear(c.fecha)}: ${textoCelda[c.estado].replace('semana', unidad)}`} />)}
        </div>
      </div>
      <div className="hb-leyenda">
        {[['cumplida', unidad === 'mes' ? 'Mes cumplido' : 'Semana cumplida'], ['no', unidad === 'mes' ? 'Mes no cumplido' : 'Semana no cumplida'], ['curso', unidad === 'mes' ? 'Mes en curso' : 'Semana en curso'], ['sin', 'Sin actividad'], ['pausa', 'En pausa']].map(([e, texto]) => (
          <span key={e}><i className={`hb-muestra hb-celda--${e}${e === 'pausa' ? ' hb-rayado' : ''}`} />{texto}</span>
        ))}
      </div>
    </section>
  )
}

export default function Detalle({ rango, desde, tareas, registrosTareas, fichas, ficha, volver, hoy, onElegir, onVolver }) {
  const { d } = ficha
  const { habito } = d
  const x = detalle(d, rango, hoy)
  const meses = esMaximoMensual(habito) ? mesesDeMaximo(d, rango, hoy) : null
  const maximo = meses && resumenMaximo(meses)
  const consumo = (n) => (n == null ? '—' : `${numero(n)} ${habito.unidad ?? ''}`.trim())
  const extra = datosDetalle(d, rango, desde, hoy, tareas, registrosTareas)
  const v = ficha.variacion
  const t = tendenciaDe(v, ficha.pausado, rango)
  const { versiones, pausas, sinInicial } = historialDeHabito(d, hoy)
  const i = fichas.indexOf(ficha)
  const otro = (paso) => onElegir(fichas[(i + paso + fichas.length) % fichas.length].id)
  const [uno, varios] = x.unidad === 'mes' ? ['mes', 'meses'] : ['semana', 'semanas']
  const desdePausa = pausas.find((p) => !p.fin)?.inicio
  const categorias = [...new Set(fichas.map((f) => f.categoria))]

  return (
    <>
      <div className="hb-caja hb-barra">
        <button className="hb-boton" onClick={onVolver}>‹ {volver}</button>
        <label>Hábito{' '}
          <select value={habito.id} onChange={(e) => onElegir(Number(e.target.value))}>
            {categorias.map((c) => (
              <optgroup key={c} label={c}>
                {fichas.filter((f) => f.categoria === c).map((f) => <option key={f.id} value={f.id}>{f.nombre}{f.pausado ? ' (en pausa)' : ''}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <button className="hb-boton" aria-label="Hábito anterior" onClick={() => otro(-1)}>‹</button>
        <button className="hb-boton" aria-label="Hábito siguiente" onClick={() => otro(1)}>›</button>
        <h2 className="hb-oculto">{habito.nombre}</h2>
        <span className="hb-barra-cat" style={{ '--c': ficha.color }}><i className="hb-punto" />{ficha.categoria} · {ficha.objetivo}</span>
        <span className={`hb-pildora${ficha.pausado ? ' hb-pildora--pausa' : ''}`}>{ficha.pausado ? `En pausa${desdePausa ? ` desde ${formatear(desdePausa)}` : ''}` : 'Activo'}</span>
        <span className="hb-barra-pct"><strong>{tanto(ficha.pct)}</strong><span>cumplimiento en el rango</span></span>
      </div>

      <div className="hb-kpis">
        {[
          ...(maximo ? [
            [`${maximo.dentro} de ${maximo.cerrados}`, 'meses dentro del límite'],
            [consumo(maximo.mejor), 'mejor mes (menor consumo)'],
            [consumo(maximo.peor), 'peor mes (mayor consumo)'],
          ] : [
            [`${x.cumplidos} de ${x.evaluados}`, `${varios} cumplid${x.unidad === 'mes' ? 'os' : 'as'}`],
            [tanto(x.mejor), `mejor ${uno}`],
            [tanto(x.peor), `peor ${uno}`],
          ]),
          [x.diasActivos, 'días con actividad'],
          [`${x.pausas.veces} ${x.pausas.veces === 1 ? 'pausa' : 'pausas'}`, x.pausas.veces ? `${x.pausas.dias} días en total` : 'sin pausas'],
        ].map(([valor, etiqueta]) => (
          <div key={etiqueta} className="hb-caja hb-kpi"><div className="hb-kpi-v">{valor}</div><div className="hb-kpi-l">{etiqueta}</div></div>
        ))}
      </div>

      <div className="hb-dos hb-dos--detalle">
        {meses ? <MesAMesMaximo meses={meses} unidad={habito.unidad} /> : <Grafica x={x} />}
        <section className="hb-caja">
          <h3>Comparativa y tendencia</h3>
          <table className="hb-comparativa">
            <thead><tr><td /><th scope="col">Actual</th><th scope="col">Anterior</th><th scope="col">Dif.</th></tr></thead>
            <tbody>
              <tr>
                <th scope="row">Cumplimiento</th>
                <td>{tanto(v.actual)}</td>
                <td>{tanto(v.anterior)}</td>
                <td className={`hb-var--${sentido(v.puntos) || 'igual'}`}>{v.puntos == null ? '—' : `${signo(v.puntos)} pts`}</td>
              </tr>
            </tbody>
          </table>
          <p className="hb-nota">{COMPARA[rango].tramo} frente a {COMPARA[rango].anterior}.</p>
          <p className={`hb-tendencia hb-var--${sentido(t.puntos) || 'igual'}`}>{t.titulo}{t.puntos != null && ` · ${signo(t.puntos)} puntos`}</p>
          <p className="hb-nota">{t.texto}</p>
        </section>
      </div>

      {/* Con «Detalle», va entre el mapa y «Objetivos y pausas», los tres a lo ancho */}
      <div className={extra ? 'hb-columna' : 'hb-dos hb-dos--calor'}>
        <Calor x={x} rango={rango} nombre={habito.nombre} />
        {extra && <DetalleDatos key={habito.id} datos={extra} unidad={habito.unidad} color={ficha.color} />}
        <section className="hb-caja">
          <h3>Objetivos y pausas</h3>
          <h4>Versiones del objetivo</h4>
          {versiones.length === 0 && <p className="hb-nota">{textoObjetivo(habito)}, desde el {formatear(habito.fecha_inicio)}</p>}
          {sinInicial === 'antigua' && <p className="hb-nota">Antes de la primera versión guardada se aplica la más antigua.</p>}
          {versiones.map((ver) => <p key={ver.fecha_inicio} className="hb-nota">Desde el {formatear(ver.fecha_inicio)}: {textoObjetivo(ver)}</p>)}
          <h4>Pausas</h4>
          {pausas.length === 0 && <p className="hb-nota">Sin pausas</p>}
          {pausas.map((p) => (
            <p key={p.inicio} className="hb-nota">{formatear(p.inicio)} – {p.fin ? formatear(p.fin) : 'sigue en pausa'} · {p.dias} días</p>
          ))}
        </section>
      </div>
    </>
  )
}

import { useLayoutEffect, useRef, useState } from 'react'
import { formatear } from '../../lib/habitos/fechas'
import { historialDeHabito } from '../../lib/habitos/porHabito'
import {
  COMPARA, alturaBarra, datosDetalle, detalle, esMaximoMensual, etiquetaPeriodo, mesesDeMaximo, resumenMaximo, sentido, signo, tanto,
  tendenciaDe, textoCelda, fraseObjetivo,
} from '../../lib/habitos/panel'
import { numero } from '../../lib/habitos/textos'
import { BotonCalculo } from './Calculo'
import DetalleDatos from './DetalleDatos'
import { MesAMesMaximo } from './Maximo'

const CELDA = { '30d': 26, '90d': 18, '12m': 11, todo: 11 }
const ANCHO_AJUSTE = 1600 // por encima, el mapa de calor queda como estaba
const ANCHO_ROTULO = 24

const rotulo = (unidad, c) => (unidad === 'mes' ? etiquetaPeriodo(unidad, c) : formatear(c))

function Grafica({ x, sinTope, sinCifra }) {
  const { periodos, suelo, unidad } = x
  const conValor = periodos.length <= 13
  const mayor = Math.max(1, ...periodos.map((p) => p.real ?? 0))
  const escala = { suelo, techo: mayor > 1 + 1e-9 ? mayor * 1.04 : 1 }
  const linea = alturaBarra(1, escala, 118)
  const compensa = sinTope && mayor > 1 + 1e-9
  return (
    <section className="hb-caja">
      <h3>{unidad === 'mes' ? 'Mes a mes' : 'Semana a semana'} {!sinCifra && <small>· línea punteada = objetivo (100 %) · la escala empieza en {suelo * 100} %{compensa && ' · la cifra es la media de los periodos: el exceso compensa, con tope 100 %'}</small>}</h3>
      {sinCifra ? <p className="hb-nota">Sin periodos cerrados en este rango: no hay cumplimiento que dibujar.</p> : periodos.length === 0 ? <p className="hb-nota">Todavía no hay {unidad === 'mes' ? 'meses' : 'semanas'} completas en el rango.</p> : (
        <>
          <div className={`hb-grafica${periodos.length > 20 ? ' hb-grafica--densa' : ''}`} style={{ '--linea': `${linea + 2}px` }}>
            {periodos.map((p) => (
              <div key={p.clave} title={`${etiquetaPeriodo(unidad, p.clave)}: ${p.valor == null ? 'sin datos o en pausa' : tanto(p.real)}`}>
                <span>{conValor && p.valor != null ? Math.round(p.real * 100) : ''}</span>
                {p.valor == null ? <i className="hb-vacio" /> : (
                  <i className={p.cumplido ? 'hb-cumplida' : 'hb-no'} style={{ height: `${alturaBarra(p.real, escala, 118)}px` }}>
                    {p.real > 1 + 1e-9 && <b className="hb-exceso" style={{ height: `${alturaBarra(p.real, escala, 118) - linea}px` }} />}
                  </i>
                )}
              </div>
            ))}
          </div>
          <div className="hb-mini-rotulos">
            <span>{rotulo(unidad, periodos[0].clave)}</span><span>{rotulo(unidad, periodos.at(-1).clave)}</span>
          </div>
          {/* La tabla va dentro de la caja oculta: una tabla no se encoge a 1 px */}
          <div className="hb-oculto">
            <table>
              <caption>Cumplimiento por {unidad}</caption>
              <tbody>{periodos.map((p) => <tr key={p.clave}><th scope="row">{etiquetaPeriodo(unidad, p.clave)}</th><td>{p.valor == null ? 'sin datos o en pausa' : tanto(p.real)}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

// Se recuerda mientras dure la sesión, al cambiar de hábito o de rango
let vistaCalor = 'dia'

/** Celdas «Por día»: una sola parada de tabulador; las flechas mueven por días y semanas. */
function RejillaDias({ celdas, lado }) {
  const ultima = celdas.findLastIndex((c) => c.textoDia !== 'día futuro')
  const [foco, setFoco] = useState(null)
  const [globo, setGlobo] = useState(null)
  const texto = (c) => `${formatear(c.fecha)}: ${c.textoDia}${c.cantidad ? ` · ${c.cantidad}` : ''}`
  const mostrar = (c, e) => {
    const r = e.currentTarget.getBoundingClientRect()
    setGlobo({ texto: texto(c), x: Math.min(Math.max(r.left + r.width / 2, 130), window.innerWidth - 130), y: r.top })
  }
  const ocultar = () => setGlobo(null)
  const tecla = (e, i) => {
    const paso = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key]
    if (e.key === 'Escape') ocultar()
    if (!paso) return
    e.preventDefault()
    e.currentTarget.parentNode.children[Math.min(Math.max(i + paso, 0), celdas.length - 1)].focus()
  }
  const activa = foco != null && foco < celdas.length ? foco : ultima
  return (
    <>
      <div className="hb-calor-rejilla" style={{ '--lado': `${lado}px` }} onMouseLeave={ocultar}>
        {celdas.map((c, i) => (
          <i key={c.fecha} role="img" aria-label={texto(c)} tabIndex={i === activa ? 0 : -1}
            className={`hb-dia--${c.dia}${c.dia === 'pausa' ? ' hb-rayado' : ''}`}
            onMouseEnter={(e) => mostrar(c, e)} onFocus={(e) => { setFoco(i); mostrar(c, e) }} onBlur={ocultar}
            onKeyDown={(e) => tecla(e, i)} />
        ))}
      </div>
      {globo && <div className="hb-globo" aria-hidden="true" style={{ left: globo.x, top: globo.y }}>{globo.texto}</div>}
    </>
  )
}

function Calor({ x, rango, nombre, color }) {
  const { celdas, semanas, meses } = x.calor
  const caja = useRef(null)
  const [ancho, setAncho] = useState(0)
  const [izq, setIzq] = useState(0)
  useLayoutEffect(() => {
    const medir = new ResizeObserver(() => setAncho(caja.current?.clientWidth ?? 0))
    medir.observe(caja.current)
    return () => medir.disconnect()
  }, [])
  // En ventanas estrechas, «Todo» encoge las celdas (nunca por debajo de 9 px) si así cabe sin desplazamiento
  const ajusta = rango === 'todo' && ancho > 0 && window.innerWidth <= ANCHO_AJUSTE
  const justo = Math.floor(ancho / semanas) - 2
  const lado = ajusta && justo >= 9 ? Math.min(CELDA[rango], justo) : CELDA[rango]
  const paso = lado + 2
  // Si no cabe, se ve primero lo más reciente
  useLayoutEffect(() => {
    if (!caja.current) return
    caja.current.scrollLeft = caja.current.scrollWidth
    setIzq(caja.current.scrollLeft)
  }, [rango, nombre, lado, ancho])
  // Al desplazar, el primer rótulo que se ve queda pegado al borde y entero
  let primero = Math.max(meses.findLastIndex((m) => m.semana * paso <= izq), 0)
  if (meses[primero + 1] && meses[primero + 1].semana * paso - izq < ANCHO_ROTULO) primero += 1
  // El último no se sale de la rejilla (sumaría desplazamiento)
  const tope = ajusta ? semanas * paso - ANCHO_ROTULO : Infinity
  const rotulos = meses.slice(primero).map((m, i) => ({ ...m, x: Math.min(i ? m.semana * paso : Math.max(m.semana * paso, izq), tope) }))
  const unidad = x.unidad === 'mes' ? 'mes' : 'semana'
  const [vista, setVista] = useState(vistaCalor)
  const porDia = vista === 'dia'
  const elegir = (v) => { vistaCalor = v; setVista(v) }
  const cuenta = (e) => celdas.filter((c) => c.estado === e).length
  const resumen = porDia
    ? x.leyenda.map(([e, t]) => `${celdas.filter((c) => c.dia === e).length} ${t.toLowerCase()}`).join(', ')
    : `${cuenta('cumplida')} días con actividad en periodos cumplidos, ${cuenta('no')} en periodos no cumplidos, ${cuenta('sin')} sin actividad y ${cuenta('pausa')} en pausa`
  const leyenda = porDia ? x.leyenda : [['cumplida', unidad === 'mes' ? 'Mes cumplido' : 'Semana cumplida'], ['no', unidad === 'mes' ? 'Mes no cumplido' : 'Semana no cumplida'], ['curso', unidad === 'mes' ? 'Mes en curso' : 'Semana en curso'], ['sin', 'Sin actividad'], ['pausa', 'En pausa']]
  const prefijo = porDia ? 'hb-dia--' : 'hb-celda--'
  return (
    <section className="hb-caja" style={{ '--c': color }}>
      <div className="hb-calor-cabeza">
        <h3>Mapa de calor <small>· cada celda es un día; {porDia ? 'muestra lo que pasó ese día' : `el color dice cómo acabó su ${unidad}`}</small></h3>
        <div className="hb-chips" role="group" aria-label="Vista del mapa de calor">
          {[['dia', 'Por día'], ['semana', `Por ${unidad}`]].map(([v, t]) => <button key={v} aria-pressed={vista === v} onClick={() => elegir(v)}>{t}</button>)}
        </div>
      </div>
      <div className="hb-calor" ref={caja} onScroll={(e) => setIzq(e.currentTarget.scrollLeft)} tabIndex={porDia ? -1 : 0} role={porDia ? 'group' : 'img'}
        aria-label={`Mapa de calor de ${nombre}: ${resumen}`}>
        <div className="hb-calor-meses" style={{ width: `${semanas * paso}px` }}>
          {rotulos.map((m) => <span key={m.semana} style={{ left: `${m.x}px` }}>{m.texto}</span>)}
        </div>
        {porDia ? <RejillaDias key={`${rango}-${nombre}`} celdas={celdas} lado={lado} /> : (
          <div className="hb-calor-rejilla" style={{ '--lado': `${lado}px` }}>
            {celdas.map((c) => <i key={c.fecha} className={`hb-celda--${c.estado}${c.estado === 'pausa' ? ' hb-rayado' : ''}`} title={`${formatear(c.fecha)}: ${textoCelda[c.estado].replace('semana', unidad)}`} />)}
          </div>
        )}
      </div>
      <div className="hb-leyenda">
        {leyenda.map(([e, texto]) => (
          <span key={e}><i className={`hb-muestra ${prefijo}${e}${e === 'pausa' ? ' hb-rayado' : ''}`} />{texto}</span>
        ))}
      </div>
      {porDia && x.recuento && <p className="hb-nota">{x.recuento}</p>}
    </section>
  )
}

export default function Detalle({ rango, desde, tareas, registrosTareas, fichas, ficha, volver, hoy, onElegir, onVolver, onCalculo }) {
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
        <span className="hb-barra-cat" style={{ '--c': ficha.color }}><i className="hb-punto" />{ficha.categoria} · {ficha.frase}</span>
        <span className={`hb-pildora${ficha.pausado ? ' hb-pildora--pausa' : ''}`}>{ficha.pausado ? `En pausa${desdePausa ? ` desde ${formatear(desdePausa)}` : ''}` : 'Activo'}</span>
        {ficha.avisoPausa && <span className="hb-pildora hb-pildora--pausa">{ficha.avisoPausa}</span>}
        <span className="hb-barra-pct"><strong>{tanto(ficha.pct)}</strong><span>{ficha.sinDatos ? 'sin periodos cerrados en este rango' : 'cumplimiento en el rango'}</span>
          <BotonCalculo de={habito.nombre} onClick={() => onCalculo({ tipo: 'habito', id: habito.id })} /></span>
      </div>

      <div className="hb-kpis">
        {[
          ...(maximo ? [
            [maximo.cerrados && !ficha.sinDatos ? `${maximo.dentro} de ${maximo.cerrados}` : '—', 'meses dentro del límite'],
            [consumo(maximo.mejor), 'mejor mes (menor consumo)'],
            [consumo(maximo.peor), 'peor mes (mayor consumo)'],
          ] : [
            [x.evaluados && !ficha.sinDatos ? `${x.cumplidos} de ${x.evaluados}` : '—', `${varios} cumplid${x.unidad === 'mes' ? 'os' : 'as'}`],
            [tanto(ficha.sinDatos ? null : x.mejor), `mejor ${uno}`],
            [tanto(ficha.sinDatos ? null : x.peor), `peor ${uno}`],
          ]),
          [x.diasActivos, 'días con actividad'],
          [`${x.pausas.veces} ${x.pausas.veces === 1 ? 'pausa' : 'pausas'}`, x.pausas.veces ? `${x.pausas.dias} días en total` : 'sin pausas'],
        ].map(([valor, etiqueta]) => (
          <div key={etiqueta} className="hb-caja hb-kpi"><div className="hb-kpi-v">{valor}</div><div className="hb-kpi-l">{etiqueta}</div></div>
        ))}
      </div>

      <div className="hb-dos hb-dos--detalle">
        {meses ? <MesAMesMaximo meses={meses} unidad={habito.unidad} /> : <Grafica x={x} sinCifra={ficha.sinDatos} sinTope={habito.tipo_medicion === 'PROPORCIONAL_SIN_TOPE'} />}
        <section className="hb-caja">
          <h3>Comparativa y tendencia</h3>
          <table className="hb-comparativa">
            <thead><tr><td /><th scope="col">Actual</th><th scope="col">Anterior</th><th scope="col">Dif.</th></tr></thead>
            <tbody>
              <tr>
                <th scope="row">Cumplimiento</th>
                <td>{tanto(v.actual)}</td>
                <td>{tanto(v.anterior)}</td>
                <td className={`hb-var--${sentido(v.puntos) || 'igual'}`}>{v.puntos == null ? '—' : `${signo(v.puntos)}\u00a0pts`}</td>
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
        <Calor x={x} rango={rango} nombre={habito.nombre} color={ficha.color} />
        {extra && <DetalleDatos key={habito.id} datos={extra} unidad={habito.unidad} color={ficha.color} />}
        <section className="hb-caja">
          <h3>Objetivos y pausas</h3>
          <h4>Versiones del objetivo</h4>
          {versiones.length === 0 && <p className="hb-nota">{fraseObjetivo(habito)}, desde el {formatear(habito.fecha_inicio)}</p>}
          {sinInicial === 'antigua' && <p className="hb-nota">Antes de la primera versión guardada se aplica la más antigua.</p>}
          {versiones.map((ver) => <p key={ver.fecha_inicio} className="hb-nota">Desde el {formatear(ver.fecha_inicio)}: {fraseObjetivo(ver)}</p>)}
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

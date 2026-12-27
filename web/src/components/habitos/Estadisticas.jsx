import { Fragment, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { porcentajeGeneral } from '../../lib/habitos/calculo'
import {
  MINIMO_DIAS, UMBRAL_TENDENCIA, celdasMes, comparativa, desgloseCategoria, lecturaCategoria, mapaCalor, mensualPorHabito, porCategoria, ranking, resumenPausas, tendencia, ventanasTendencia,
} from '../../lib/habitos/estadisticas'
import { urlHabito } from '../../lib/habitos/enlaces'
import { formatear } from '../../lib/habitos/fechas'
import { mesesParciales } from '../../lib/habitos/porHabito'
import Barras from './Barras'
import EnlaceHabito from './EnlaceHabito'
import MapaCalor, { LeyendaMapa } from './MapaCalor'
import PanelPorHabito from './PanelPorHabito'
import VerDatos from './VerDatos'
import { marcaDe, tanto } from './comun'

const corta = (f) => formatear(f, { day: 'numeric', month: 'short' })
const conSigno = (n) => (n > 0 ? `+${n}` : `${n}`)
const textoDelDia = (d) => `${formatear(d.fecha, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}: ${
  d.total ? `${d.hechos} de ${d.total} cumplidos` : 'sin hábitos aplicables'}${d.enCurso ? ' (en curso)' : ''}`

function Mapa({ dias }) {
  const porFecha = useMemo(() => new Map(dias.map((d) => [d.fecha, d])), [dias])
  const fechas = useMemo(() => dias.map((d) => d.fecha), [dias])
  return (
    <section className="hb-tarjeta hb-ancho">
      <h3>Hábitos diarios cumplidos cada día</h3>
      <p className="hb-nota">Cada celda es un día; el color es el porcentaje de hábitos diarios cumplidos ese día.</p>
      <MapaCalor fechas={fechas} titulo="Hábitos diarios cumplidos cada día"
        texto={(f) => textoDelDia(porFecha.get(f))}
        clase={(f) => `hb-n-${porFecha.get(f).enCurso ? 'curso' : porFecha.get(f).nivel ?? 'nada'}`} />
      <LeyendaMapa clases={[['hb-n-nada', 'Sin hábitos'], ['hb-n-0', '0 %'], ['hb-n-1', 'Menos del 50 %'],
        ['hb-n-2', '50–74 %'], ['hb-n-3', '75–99 %'], ['hb-n-4', '100 %'], ['hb-n-curso', 'Hoy, en curso']]} />
      <VerDatos cabeceras={['Día', 'Cumplidos', 'Aplicables']}
        filas={[...dias].reverse().map((d) => [d.fecha, formatear(d.fecha), d.hechos, d.total])} />
    </section>
  )
}

function Categorias({ lista, mensual, colores, parciales }) {
  const conocidas = new Set(lista.map((c) => c.id).filter((id) => id != null))
  const conDesglose = lista.map((c) => ({
    ...c,
    desglose: desgloseCategoria(c.meses, mensual.filter((h) => (c.id == null ? !conocidas.has(h.categoriaId) : h.categoriaId === c.id))),
  }))
  return (
    <section className="hb-tarjeta hb-ancho">
      <h3>Cumplimiento mensual por categoría</h3>
      <p className="hb-nota">
        Cada barra es la media ponderada de los hábitos de la categoría; en cada uno, el % de periodos cumplidos del mes:
        días, semanas o meses según el hábito.
      </p>
      {parciales && <p className="hb-nota">Los meses de los extremos son parciales.</p>}
      <div className="hb-multiples">
        {conDesglose.map((c) => (
          <Barras key={c.id ?? 'sin'} titulo={`${c.nombre}: cumplimiento mensual`} mensual color={colores.get(c.id)}
            cabecera={(
              <span className="hb-cat-titulo">
                <span className="hb-punto" style={{ background: colores.get(c.id) }} />
                <strong>{c.nombre}</strong>
                <span className="hb-cat-pct">{c.pct == null ? '—' : tanto(c.pct)}</span>
              </span>
            )}
            maximo={100} formato={(v) => `${v} %`} navegable
            datos={c.desglose.map((m) => ({
              clave: m.inicio,
              texto: lecturaCategoria(m),
              valor: m.valor == null ? null : Math.round(m.valor * 100),
              pausa: m.enPausa > 0,
              marca: marcaDe(m),
            }))}
            tabla={{
              cabeceras: ['Mes', 'Evaluables', 'Cumplidos', 'En pausa', '%'],
              filas: [...c.desglose].reverse().map((m) => [
                m.inicio, `${formatear(m.inicio, { month: 'long', year: 'numeric' })}${m.enCurso ? ' (en curso)' : ''}`, ...celdasMes(m),
              ]),
            }} />
        ))}
      </div>
    </section>
  )
}

const FLECHAS = { sube: '▲', baja: '▼', igual: '=', sinDatos: '—' }
const textoTendencia = (t) => (t.sentido === 'sinDatos' ? 'Sin datos suficientes' : `${conSigno(t.puntos)} puntos`)

function Ranking({ datos, categorias, tendencias, colores, rango, categoria, setCategoria }) {
  const filas = ranking(datos, categoria)
  const porId = new Map(tendencias.map((t) => [t.id, t]))
  return (
    <section className="hb-tarjeta">
      <div className="hb-fila">
        <h3>Ranking de hábitos</h3>
        <select className="hb-select" aria-label="Categoría del ranking" value={categoria ?? ''}
          onChange={(e) => setCategoria(e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">Todas las categorías</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </div>
      <p className="hb-nota">Cumplimiento del rango. La flecha compara los últimos 30 días con los 90 anteriores.</p>
      <ul className="hb-claves">
        {categorias.map((c) => <li key={c.id}><span className="hb-punto" style={{ background: colores.get(c.id) }} />{c.nombre}</li>)}
      </ul>
      <ol className="hb-ranking">
        {filas.map((f) => {
          const t = porId.get(f.id)
          const d = datos.find((x) => x.habito.id === f.id)
          const color = colores.get(d.habito.categoria_id) ?? colores.get(null)
          return (
            <li key={f.id}>
              <Link className="hb-fila-enlace" to={urlHabito(f.id, rango)}>
              <span className="hb-oculto">Ver estadísticas de </span>
              <span className="hb-nombre" title={f.nombre}>{f.nombre}</span>
              <svg className="hb-barra-h" aria-hidden="true">
                <rect className="hb-barra-fondo" width="100%" height="100%" rx="4" />
                {!f.sinDatos && <rect className="hb-barra" style={{ fill: color }} width={`${f.pct * 100}%`} height="100%" rx="4" />}
              </svg>
              <strong>{f.sinDatos ? '—' : tanto(f.pct)}</strong>
              <span className={`hb-tendencia hb-tendencia--${t.sentido}`} title={textoTendencia(t)}>
                <span aria-hidden="true">{FLECHAS[t.sentido]}</span>
                <span className="hb-oculto">{textoTendencia(t)}</span>
              </span>
              </Link>
            </li>
          )
        })}
      </ol>
      <VerDatos cabeceras={['Hábito', 'Cumplimiento', 'Tendencia']}
        filas={filas.map((f) => [f.id, <EnlaceHabito id={f.id} nombre={f.nombre} rango={rango} />, f.sinDatos ? '—' : tanto(f.pct), textoTendencia(porId.get(f.id))])} />
    </section>
  )
}

/** Nombres separados por comas, cada uno con su enlace. */
function Nombres({ lista, rango }) {
  return lista.map((t, i) => (
    <Fragment key={t.id}>{i > 0 && ', '}<EnlaceHabito id={t.id} nombre={t.nombre} rango={rango} /></Fragment>
  ))
}

function Tendencia({ tendencias, hoy, rango }) {
  const { reciente, anterior } = ventanasTendencia(hoy)
  const de = (sentido) => tendencias.filter((t) => t.sentido === sentido)
  const lista = (titulo, sentido, orden) => (
    <div>
      <h4 className={`hb-tendencia--${sentido}`}>{FLECHAS[sentido]} {titulo}</h4>
      {de(sentido).length === 0 ? <p className="hb-nota">Ninguno.</p> : (
        <ul>
          {de(sentido).sort(orden).map((t) => (
            <li key={t.id}><EnlaceHabito id={t.id} nombre={t.nombre} rango={rango} />: <strong>{conSigno(t.puntos)} puntos</strong> <span className="hb-nota">({t.antes} % → {t.ahora} %)</span></li>
          ))}
        </ul>
      )}
    </div>
  )
  const sinDatos = de('sinDatos')
  return (
    <section className="hb-tarjeta">
      <h3>Tendencia</h3>
      <p className="hb-nota">
        Del {corta(reciente[0])} al {corta(reciente[1])}, frente al periodo del {corta(anterior[0])} al {corta(anterior[1])}. No depende del rango.
      </p>
      {lista('Suben', 'sube', (a, b) => b.puntos - a.puntos)}
      {lista('Bajan', 'baja', (a, b) => a.puntos - b.puntos)}
      <p className="hb-nota">Sin cambios (menos de {UMBRAL_TENDENCIA} puntos): {de('igual').length ? <Nombres lista={de('igual')} rango={rango} /> : 'ninguno'}.</p>
      {sinDatos.length > 0 && (
        <p className="hb-nota">
          Fuera de la comparación por tener menos de {MINIMO_DIAS} días aplicables o ningún periodo cerrado en algún tramo: <Nombres lista={sinDatos} rango={rango} />.
        </p>
      )}
    </section>
  )
}

function Comparativa({ titulo, datos, vacio }) {
  if (!datos) return <div><h4>{titulo}</h4><p className="hb-nota">{vacio}</p></div>
  const { actual, anterior } = datos
  const puntos = actual.pct == null || anterior.pct == null ? null : Math.round(actual.pct * 100) - Math.round(anterior.pct * 100)
  const tramo = (t) => (t.desde === t.hasta ? corta(t.desde) : `${corta(t.desde)} – ${corta(t.hasta)}`)
  const pct = (t) => (t.pct == null ? '—' : tanto(t.pct))
  return (
    <div>
      <h4>{titulo}</h4>
      <table className="hb-tabla hb-comparativa">
        <thead>
          <tr>
            <td />
            <th scope="col">Actual<small>{tramo(actual)}</small></th>
            <th scope="col">Anterior<small>{tramo(anterior)}</small></th>
            <th scope="col">Diferencia</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Cumplimiento</th>
            <td>{pct(actual)}</td>
            <td>{pct(anterior)}</td>
            <td>{puntos == null ? '—' : `${conSigno(puntos)} puntos`}</td>
          </tr>
          <tr>
            <th scope="row">Hábitos cumplidos</th>
            <td>{actual.cumplidos} de {actual.total}</td>
            <td>{anterior.cumplidos} de {anterior.total}</td>
            <td>{conSigno(actual.cumplidos - anterior.cumplidos)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

function Pausas({ lista, rango }) {
  return (
    <section className="hb-tarjeta">
      <h3>Pausas</h3>
      {lista.length === 0 ? <p className="hb-nota">Ningún hábito ha estado en pausa en este rango.</p> : (
        <table className="hb-tabla">
          <thead><tr><th scope="col">Hábito</th><th scope="col">Días en pausa</th><th scope="col">Pausas</th><th scope="col">En pausa desde</th></tr></thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id}>
                <th scope="row"><EnlaceHabito id={p.id} nombre={p.nombre} rango={rango} /></th>
                <td>{p.dias}</td>
                <td>{p.pausas}</td>
                <td>{p.enPausa ? (p.desdeCuando ? formatear(p.desdeCuando) : 'Sí') : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

/** Se monta solo con la pestaña abierta, así que nada de esto se calcula antes. */
export default function Estadisticas({ habitos, categorias, colores, desde, hoy, rango, categoriaRanking, onCategoriaRanking, orden, onOrden }) {
  const global = useMemo(() => porcentajeGeneral(habitos, hoy), [habitos, hoy])
  const dias = useMemo(() => mapaCalor(habitos, desde, hoy), [habitos, desde, hoy])
  const grupos = useMemo(() => porCategoria(habitos, categorias, desde, hoy), [habitos, categorias, desde, hoy])
  const mensual = useMemo(() => mensualPorHabito(habitos, desde, hoy), [habitos, desde, hoy])
  const tendencias = useMemo(() => tendencia(habitos, hoy), [habitos, hoy])
  const semana = useMemo(() => comparativa(habitos, hoy, 'semana'), [habitos, hoy])
  const mes = useMemo(() => comparativa(habitos, hoy, 'mes'), [habitos, hoy])
  const pausas = useMemo(() => resumenPausas(habitos, desde, hoy), [habitos, desde, hoy])

  return (
    <>
      <p className="hb-rango">
        Del {formatear(desde)} al {formatear(hoy)} · cumplimiento global <strong>{tanto(global)}</strong> (periodos cerrados).
      </p>
      <div className="hb-bloques">
        <section className="hb-tarjeta">
          <h3>Comparativa de periodos</h3>
          <p className="hb-nota">
            Solo días terminados (hasta ayer) y hasta el mismo día en los dos; no depende del rango. No es comparable con el
            cumplimiento global: aquí un hábito semanal sin cumplir a mitad de semana cuenta como no cumplido. «Hábitos
            cumplidos 3 de 11» significa que, de 11 que entran en la comparación, 3 ya han alcanzado su objetivo.
          </p>
          <div className="hb-comparativas">
            <Comparativa titulo="Esta semana frente a la anterior" datos={semana} vacio="La semana empieza hoy: todavía no hay días terminados." />
            <Comparativa titulo="Este mes frente al anterior" datos={mes} vacio="El mes empieza hoy: todavía no hay días terminados." />
          </div>
        </section>
        <div className="hb-tres">
          <Ranking datos={habitos} categorias={categorias} tendencias={tendencias} colores={colores} rango={rango}
            categoria={categoriaRanking} setCategoria={onCategoriaRanking} />
          <Tendencia tendencias={tendencias} hoy={hoy} rango={rango} />
          <Pausas lista={pausas} rango={rango} />
        </div>
        <Categorias lista={grupos} mensual={mensual} colores={colores} parciales={mesesParciales(desde, hoy)} />
        <PanelPorHabito habitos={habitos} categorias={categorias} colores={colores} desde={desde} hoy={hoy} rango={rango}
          parciales={mesesParciales(desde, hoy)} orden={orden} onOrden={onOrden} />
        <Mapa dias={dias} />
      </div>
    </>
  )
}

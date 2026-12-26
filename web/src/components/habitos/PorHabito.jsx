import { useMemo } from 'react'
import { evolucion } from '../../lib/habitos/calculo'
import { MINIMO_DIAS, UMBRAL_TENDENCIA } from '../../lib/habitos/estadisticas'
import { formatear, inicioMes } from '../../lib/habitos/fechas'
import {
  cifrasDeHabito, comparativaDeHabito, historialDeHabito, mapaHabito, mesesParciales, notaExtremos, periodoDeHabito,
  periodosDeHabito, tareasDeHabito, tendenciaDeHabito, tipoDeHabito, valoresDiarios,
} from '../../lib/habitos/porHabito'
import { etiquetaEstado, leyendaDe, textoDia } from '../../lib/habitos/textos'
import Barras from './Barras'
import Cifra from './Cifra'
import MapaCalor, { LeyendaMapa } from './MapaCalor'
import VerDatos from './VerDatos'
import { numero, tanto, textoObjetivo } from './comun'

const corta = (f) => formatear(f, { day: 'numeric', month: 'short' })
const conSigno = (n) => (n > 0 ? `+${numero(n)}` : numero(n))
const NOMBRE = { semana: ['semana', 'semanas', 'Esta semana frente a la anterior'], mes: ['mes', 'meses', 'Este mes frente al anterior'] }

const textoPeriodo = (tipo, inicio) => (tipo === 'mes'
  ? formatear(inicio, { month: 'long', year: 'numeric' })
  : `Semana del ${formatear(inicio)}`)

function Cifras({ d, c }) {
  const [uno, varios] = NOMBRE[c.periodo]
  const unidad = d.habito.unidad ? ` ${d.habito.unidad}` : ''
  const valor = (n) => `${numero(n)}${unidad}`
  const cuando = (p) => (p ? textoPeriodo(c.periodo, p.inicio) : null)
  const cuenta = (n) => (n == null ? '—' : numero(n))
  const deTotal = (n) => (c.periodos ? `${n} de ${c.periodos}` : '—')
  if (c.tipo === 'veces') {
    const diario = d.habito.frecuencia === 'DIARIA'
    return (
      <div className="hb-cifras">
        <Cifra valor={cuenta(c.hechas)} texto={diario ? 'días cumplidos' : 'veces cumplidas'} />
        <Cifra valor={cuenta(c.falladas)} texto={diario ? 'días fallados' : 'veces falladas'} />
        <Cifra valor={deTotal(c.cumplidos)} texto={diario ? 'semanas completas' : `${varios} cumplid${c.periodo === 'mes' ? 'os' : 'as'}`} />
        <Cifra valor={c.porcentaje == null ? '—' : tanto(c.porcentaje)} texto={`de ${varios}`} />
      </div>
    )
  }
  return (
    <div className="hb-cifras">
      {c.tipo === 'cantidad' && <Cifra valor={valor(c.total)} texto="total en el rango" />}
      <Cifra valor={c.periodos ? valor(c.media) : '—'} texto={`media por ${uno}`} />
      {c.tipo === 'limite' ? (
        <>
          <Cifra valor={c.maximo ? valor(c.maximo.progreso) : '—'} texto={`máximo en ${c.periodo === 'mes' ? 'un mes' : 'una semana'}`} detalle={cuando(c.maximo)} />
          <Cifra valor={valor(d.habito.limite_maximo ?? 0)} texto={`límite actual ${{ DIARIA: 'al día', SEMANAL: 'a la semana', MENSUAL: 'al mes' }[d.habito.frecuencia]}`} />
          <Cifra valor={deTotal(c.superados)} texto={`${varios} por encima del límite`} />
        </>
      ) : (
        <>
          <Cifra valor={c.maximo ? valor(c.maximo.progreso) : '—'} texto={`mejor ${uno} (máximo)`} detalle={cuando(c.maximo)} />
          <Cifra valor={c.peor ? valor(c.peor.progreso) : '—'} texto={`peor ${uno}`} detalle={cuando(c.peor)} />
          <Cifra valor={c.diasConRegistro} texto="días con registro" />
        </>
      )}
    </div>
  )
}

function Comparativa({ d, datos }) {
  const [, , titulo] = NOMBRE[periodoDeHabito(d.habito)]
  if (!datos) return <div><h4>{titulo}</h4><p className="hb-nota">El periodo empieza hoy: todavía no hay días terminados.</p></div>
  const { actual, anterior } = datos
  const tipo = tipoDeHabito(d.habito)
  const unidad = tipo !== 'veces' && d.habito.unidad ? ` ${d.habito.unidad}` : ''
  const tramo = (t) => (t.desde === t.hasta ? corta(t.desde) : `${corta(t.desde)} – ${corta(t.hasta)}`)
  const pct = (t) => (t.pct == null ? '—' : tanto(t.pct))
  const puntos = actual.pct == null || anterior.pct == null ? null : Math.round(actual.pct * 100) - Math.round(anterior.pct * 100)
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
            <th scope="row">{tipo === 'veces' ? 'Veces' : 'Cantidad'}</th>
            <td>{numero(actual.registrado)}{unidad}</td>
            <td>{numero(anterior.registrado)}{unidad}</td>
            <td>{conSigno(actual.registrado - anterior.registrado)}{unidad}</td>
          </tr>
          <tr>
            <th scope="row">Cumplimiento</th>
            <td>{pct(actual)}</td>
            <td>{pct(anterior)}</td>
            <td>{puntos == null ? '—' : `${conSigno(puntos)} puntos`}</td>
          </tr>
        </tbody>
      </table>
      <p className="hb-nota">Solo días terminados y hasta el mismo día en los dos.{(actual.pct == null || anterior.pct == null) && ' «—»: en pausa en ese tramo, o hábito nuevo sin ningún periodo cerrado.'}</p>
    </div>
  )
}

function Tendencia({ t }) {
  const titulos = { sube: '▲ Sube', baja: '▼ Baja', igual: '= Sin cambios', sinDatos: 'Datos insuficientes' }
  return (
    <div>
      <h4>Tendencia: últimos 30 días frente a los 90 anteriores</h4>
      <p className={`hb-tendencia-grande hb-tendencia--${t.sentido}`}>{titulos[t.sentido]}{t.sentido !== 'sinDatos' && ` · ${conSigno(t.puntos)} puntos`}</p>
      <p className="hb-nota">
        {t.sentido === 'sinDatos'
          ? `Hacen falta al menos ${MINIMO_DIAS} días aplicables y algún periodo cerrado en cada tramo.`
          : `De ${t.antes} % a ${t.ahora} %. Cuenta como cambio a partir de ${UMBRAL_TENDENCIA} puntos.`}
      </p>
    </div>
  )
}

function Mapa({ d, desde, hoy }) {
  const dias = useMemo(() => mapaHabito(d, desde, hoy), [d, desde, hoy])
  const porFecha = useMemo(() => new Map(dias.map((x) => [x.fecha, x])), [dias])
  const fechas = useMemo(() => dias.map((x) => x.fecha), [dias])
  const texto = (f) => textoDia(d, f, porFecha.get(f).estado)
  const leyenda = [...leyendaDe(d.habito).filter((e) => e !== 'pendiente'), 'enCurso']
  return (
    <section className="hb-tarjeta">
      <div className="hb-titulo-linea">
        <h3>Mapa de calor</h3>
        <p className="hb-nota">Cada celda es un día; el color dice cómo fue ese día.</p>
      </div>
      <MapaCalor maxCelda={20} fechas={fechas} titulo={`Mapa de calor de ${d.habito.nombre}`} texto={texto} clase={(f) => `hb-m-${porFecha.get(f).estado}`} />
      <LeyendaMapa clases={leyenda.map((e) => [`hb-m-${e}`, etiquetaEstado(d.habito, e)])} />
      <VerDatos cabeceras={['Día', 'Estado', 'Valor']}
        filas={[...dias].reverse().map((x) => [x.fecha, formatear(x.fecha), etiquetaEstado(d.habito, x.estado), x.valor == null ? '—' : numero(x.valor)])} />
    </section>
  )
}

function Historial({ d, hoy }) {
  const { sinInicial, versiones, pausas } = historialDeHabito(d, hoy)
  return (
    <section className="hb-tarjeta hb-desplazable">
      {/* Con foco para poder desplazar la lista con el teclado */}
      <div className="hb-desplazable-scroll" tabIndex={0} role="region" aria-label="Historial de objetivos y pausas">
      <h3>Historial de objetivos y pausas</h3>
      <div className="hb-comparativas">
        <div>
          <h4>Versiones del objetivo</h4>
          {sinInicial === 'actual' && <p className="hb-nota">Sin versión inicial: se usa el objetivo actual, «{textoObjetivo(d.habito)}».</p>}
          {sinInicial === 'antigua' && (
            <p className="hb-nota">Sin versión inicial: antes del {formatear(versiones.at(-1).fecha_inicio)} se aplica la versión más antigua.</p>
          )}
          {versiones.length > 0 && (
            <ul>{versiones.map((v) => <li key={v.fecha_inicio}>Desde el {formatear(v.fecha_inicio)}: {textoObjetivo(v)}</li>)}</ul>
          )}
        </div>
        <div>
          <h4>Pausas</h4>
          {pausas.length === 0 ? <p className="hb-nota">Nunca se ha pausado.</p> : (
            <table className="hb-tabla">
              <thead><tr><th scope="col">Inicio</th><th scope="col">Fin</th><th scope="col">Días</th></tr></thead>
              <tbody>
                {pausas.map((p) => (
                  <tr key={p.inicio}>
                    <th scope="row">{formatear(p.inicio)}</th>
                    <td>{p.fin ? formatear(p.fin) : 'Sigue en pausa'}</td>
                    <td>{p.dias}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      </div>
    </section>
  )
}

function Tareas({ lista }) {
  return (
    <section className="hb-tarjeta hb-desplazable">
      {/* Con foco para poder desplazar la lista con el teclado */}
      <div className="hb-desplazable-scroll" tabIndex={0} role="region" aria-label="Cumplimiento por tarea">
        <h3>Cumplimiento por tarea</h3>
        <ul className="hb-tareas">
          {lista.map((t) => (
            <li key={t.id}>
              <span className="hb-tarea-nombre">{t.nombre}</span>
              <strong>{t.dias ? tanto(t.hechos / t.dias) : '—'}</strong>
              <svg className="hb-barra-h" aria-hidden="true">
                <rect className="hb-barra-fondo" width="100%" height="100%" rx="3" />
                {t.hechos > 0 && <rect className="hb-barra" width={`${(t.hechos / t.dias) * 100}%`} height="100%" rx="3" />}
              </svg>
              <small>{t.dias ? `${t.hechos} de ${t.dias} días registrados` : 'Sin registros'}</small>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Valores({ d, desde }) {
  const serie = useMemo(() => valoresDiarios(d, desde), [d, desde])
  if (!serie) return null
  const unidad = d.habito.unidad ?? 'cantidad'
  return (
    <section className="hb-tarjeta">
      <Barras diaria titulo={`Valores diarios (${unidad})`} cabecera={<h3>Valores diarios ({unidad})</h3>} objetivo={serie.objetivo}
        datos={serie.dias.map((x) => ({ clave: x.fecha, etiqueta: formatear(x.fecha), valor: x.valor }))} />
    </section>
  )
}

function Panel({ d, desde, hoy, tareas, registrosTareas }) {
  const { habito } = d
  const tipo = periodoDeHabito(habito)
  const cifras = useMemo(() => cifrasDeHabito(d, desde, hoy), [d, desde, hoy])
  const comparativa = useMemo(() => comparativaDeHabito(d, hoy), [d, hoy])
  const tendencia = useMemo(() => tendenciaDeHabito(d, hoy), [d, hoy])
  const barras = useMemo(() => {
    const periodos = periodosDeHabito(d, desde)
    const porInicio = new Map(evolucion(periodos, tipo, Infinity).map((g) => [g.inicio, g.valor]))
    const unidad = habito.unidad && tipoDeHabito(habito) !== 'veces' ? ` ${habito.unidad}` : ''
    return periodos
      .map((p) => ({ ...p, clave: tipo === 'mes' ? inicioMes(p.inicio) : p.inicio }))
      .map((p) => ({
        clave: p.clave,
        etiqueta: textoPeriodo(tipo, p.inicio),
        corta: corta(p.inicio),
        valor: Math.round((porInicio.get(p.clave) ?? Math.min(p.pct, 1)) * 100),
        detalle: `${numero(p.progreso)} de ${numero(p.objetivo)}${unidad}`,
      }))
  }, [d, desde, habito, tipo])
  const porTarea = useMemo(() => tareasDeHabito(d, tareas, registrosTareas, desde), [d, tareas, registrosTareas, desde])
  const extremos = notaExtremos(barras.map((b) => b.clave), tipo, desde, d.hoy, habito.fecha_inicio)

  return (
    <>
      <section className="hb-tira">
        <h3 className="hb-oculto">Cifras</h3>
        <Cifras d={d} c={cifras} />
        <p className="hb-nota">Las cifras por periodo cuentan {NOMBRE[tipo][1]} {tipo === 'mes' ? 'cerrados' : 'cerradas'} del rango.</p>
      </section>

      <div className={`hb-central${porTarea.length ? ' hb-con-tareas' : ''}`}>
        <section className="hb-tarjeta">
          <h3>Comparativa y tendencia</h3>
          <div className="hb-dos-col">
            <Comparativa d={d} datos={comparativa} />
            <div>
              <Tendencia t={tendencia} />
              <Barras compacta titulo={`Cumplimiento por ${NOMBRE[tipo][0]}`} datos={barras} mensual={tipo === 'mes'} maximo={100} formato={(v) => `${v} %`} />
              {extremos && <p className="hb-nota">{extremos}</p>}
            </div>
          </div>
        </section>
        {porTarea.length > 0 && <Tareas lista={porTarea} />}
        <Historial d={d} hoy={hoy} />
      </div>

      <Mapa d={d} desde={desde} hoy={hoy} />
      <Valores d={d} desde={desde} />
    </>
  )
}

/** Desplegable por categorías y el panel del hábito elegido. */
export default function PorHabito({ grupos, elegido, onElegir, desde, hoy, tareas, registrosTareas }) {
  const grupo = grupos.find((g) => g.habitos.some((d) => d === elegido))
  const d = elegido
  const { habito } = d
  const estado = habito.pausado ? 'En pausa' : d.critico ? 'Crítico hoy' : 'Activo'
  return (
    <div className="hb-ph">
      {/* La franja no lleva key: así el desplegable conserva el foco al cambiar de hábito */}
      <header className="hb-tarjeta hb-franja">
        <label>
          Hábito{' '}
          <select className="hb-select" value={habito.id} onChange={(e) => onElegir(e.target.value)}>
            {grupos.map((g) => (
              <optgroup key={g.id ?? 'sin'} label={g.nombre}>
                {g.habitos.map((x) => <option key={x.habito.id} value={x.habito.id}>{x.habito.nombre}{x.habito.pausado ? ' (en pausa)' : ''}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <h2 className="hb-oculto">{habito.nombre}</h2>
        <p>{grupo?.nombre ?? 'Sin categoría'} · {textoObjetivo(habito)}</p>
        <p className="hb-nota">
          <span className={`hb-etiqueta${d.critico ? '' : habito.pausado ? ' hb-etiqueta--neutra' : ' hb-etiqueta--ok'}`}>{estado}</span> Desde el {formatear(habito.fecha_inicio)}
        </p>
        {/* Cortada a una línea: entera al pasar el ratón, al recibir el foco y para el lector de pantalla */}
        {habito.descripcion?.trim() && <p className="hb-descripcion" title={habito.descripcion} tabIndex={0}>{habito.descripcion}</p>}
        <p className="hb-rango">
          Del {formatear(desde)} al {formatear(hoy)}{periodoDeHabito(habito) === 'mes' && mesesParciales(desde, hoy) && ' · los meses de los extremos son parciales'}
        </p>
        <p className="hb-grande"><strong>{tanto(d.pct)}</strong><span>cumplimiento en el rango</span></p>
      </header>
      <Panel key={habito.id} d={d} desde={desde} hoy={hoy} tareas={tareas} registrosTareas={registrosTareas} />
    </div>
  )
}

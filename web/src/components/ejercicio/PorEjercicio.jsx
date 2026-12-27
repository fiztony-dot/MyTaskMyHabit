import { useMemo, useState } from 'react'
import {
  comparativaSemana, enRango, esNatacion, mejorPeor, nombreActividad, periodos, porActividad, rachaSemanas, tendencia, totales, ventana,
} from '../../lib/ejercicio/calculo'
import {
  calorias, conSigno, diaCorto, diaLargo, distancia, duracion, numero, pulso, SIN,
} from '../../lib/ejercicio/formato'
import { agrupacionDetalle, datosEvolucion, diferencias, flecha } from '../../lib/ejercicio/vista'
import { inicioRango } from '../../lib/habitos/calculo'
import Cifra from '../habitos/Cifra'
import Grafica from './Grafica'
import Natacion from './Natacion'
import Sesiones from './Sesiones'

const semanas = (n) => `${n} ${n === 1 ? 'semana' : 'semanas'}`
const tramo = (t) => (t.desde === t.hasta ? diaCorto(t.desde) : `${diaCorto(t.desde)} – ${diaCorto(t.hasta)}`)
const porSemana = (t, campo) => (t[campo] == null ? null : t[campo] / (t.dias / 7))
const unDecimal = (n) => (n == null ? SIN : n.toLocaleString('es-ES', { maximumFractionDigits: 1 }))

function TablaComparativa({ actual, anterior, filas, cabeceras }) {
  return (
    <table className="hb-tabla hb-comparativa">
      <thead>
        <tr>
          <td />
          <th scope="col">{cabeceras[0]}<small>{tramo(actual)}</small></th>
          <th scope="col">{cabeceras[1]}<small>{tramo(anterior)}</small></th>
          <th scope="col">Diferencia</th>
        </tr>
      </thead>
      <tbody>
        {filas.map(([texto, a, b, formato]) => (
          <tr key={texto}>
            <th scope="row">{texto}</th>
            <td>{formato(a)}</td>
            <td>{formato(b)}</td>
            <td>{a == null || b == null ? SIN : conSigno(a - b, formato)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const AGRUPACIONES = [['sesion', 'Sesión'], ['semana', 'Semana'], ['mes', 'Mes']]

function Evolucion({ lista, rango, desde, hoy, color, onAbrir }) {
  // La elección a mano vale para el rango en que se hizo; en otro, manda el suyo
  const [manual, setManual] = useState(null)
  const tipo = manual?.rango === rango ? manual.tipo : agrupacionDetalle(rango)
  const porSesion = tipo === 'sesion'
  const trozos = datosEvolucion(lista, tipo, desde, hoy)
  const unidad = AGRUPACIONES.find(([clave]) => clave === tipo)[1].toLowerCase()
  const grafica = (titulo, valor, formato) => {
    const datos = trozos.map((p) => {
      const v = valor(p)
      const nombre = `${p.nombre}${p.enCurso ? ' (en curso)' : p.parcial ? ' (parcial)' : ''}`
      return {
        ...p, etiqueta: nombre, valor: v, texto: `${nombre}: ${v == null ? SIN : formato(v)}`,
        marca: porSesion && v == null ? '—' : null,
      }
    })
    return (
      <Grafica key={`${titulo}-${tipo}`} titulo={`${titulo} por ${unidad}`} mensual={tipo === 'mes'} datos={datos} formato={formato}
        color={color} marcarMejor onElegir={porSesion ? (d) => onAbrir(d.sesion) : undefined}
        nota={porSesion && datos.some((d) => d.valor == null) && 'La marca vertical «—» es una sesión sin ese dato, no un cero.'}
        tabla={{
          cabeceras: ['Periodo', titulo],
          filas: [...datos].reverse().map((d) => [d.clave, d.etiqueta, d.valor == null ? SIN : formato(d.valor)]),
        }} />
    )
  }
  return (
    <section className="hb-tarjeta">
      <div className="hb-fila">
        <h3>Evolución</h3>
        <div className="hb-segmentos" role="group" aria-label="Agrupar">
          <span className="hb-nota" aria-hidden="true">Agrupar:</span>
          {AGRUPACIONES.map(([clave, texto]) => (
            <button key={clave} aria-pressed={tipo === clave} onClick={() => setManual({ rango, tipo: clave })}>{texto}</button>
          ))}
        </div>
      </div>
      {trozos.length === 0 ? <p className="hb-nota">Sin sesiones en este rango.</p> : (
        <>
          <div className="ej-evolucion">
            {!porSesion && grafica('Sesiones', (p) => p.sesiones, numero)}
            {grafica('Minutos', (p) => (p.duracionSeg == null ? null : Math.round(p.duracionSeg / 60)), (v) => `${numero(v)} min`)}
            {trozos.some((p) => p.distanciaM != null) && grafica('Distancia', (p) => p.distanciaM, distancia)}
          </div>
          <p className="hb-nota">
            En color fuerte y con su valor, {porSesion ? 'la sesión más alta' : `el mejor ${unidad === 'mes' ? 'mes' : 'periodo'} cerrado y entero`}
            {!porSesion && '; con trazo discontinuo, el que está en curso'}.
            {trozos[0].parcial && ' El primero está incompleto y no cuenta.'}
          </p>
        </>
      )}
    </section>
  )
}

function Comparativas({ semana, tend }) {
  const [abierto, setAbierto] = useState(false)
  const vacias = semana && semana.actual.sesiones === 0 && semana.anterior.sesiones === 0
  const enLinea = (pares) => pares.map(([texto, c]) => (
    <span key={texto} className="ej-diferencia">{texto} <span className={`hb-tendencia--${c.sentido}`}>{flecha(c)}</span></span>
  ))
  return (
    <section className="hb-tarjeta ej-comparativas">
      <h3 className="hb-oculto">Comparativas</h3>
      <div className="ej-franja">
        <p>
          <strong>Esta semana frente a la anterior</strong>
          {vacias ? <span>Sin sesiones en ninguna de las dos semanas</span>
            : semana ? enLinea(diferencias(semana.actual, semana.anterior)) : <span>aún sin días terminados</span>}
        </p>
        <p>
          <strong>30 días frente a los 90 anteriores</strong>
          {tend ? enLinea([['Sesiones', tend.sesiones], ['Tiempo', tend.duracionSeg], ['Distancia', tend.distanciaM]]
            .filter(([, c]) => c.sentido !== 'sinDatos')) : <span>faltan datos</span>}
        </p>
        <button className="hb-boton" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
          {abierto ? 'Ocultar detalle' : 'Ver detalle'}
        </button>
      </div>
      {abierto && (
        <div className="hb-comparativas">
          <div>
            <h4>Esta semana frente a la anterior</h4>
            {vacias ? (
              <p>Sin sesiones en ninguna de las dos semanas</p>
            ) : semana ? (
              <TablaComparativa actual={semana.actual} anterior={semana.anterior} cabeceras={['Actual', 'Anterior']}
                filas={[
                  ['Sesiones', semana.actual.sesiones, semana.anterior.sesiones, numero],
                  ['Tiempo', semana.actual.duracionSeg, semana.anterior.duracionSeg, duracion],
                  ['Distancia', semana.actual.distanciaM, semana.anterior.distanciaM, distancia],
                ]} />
            ) : <p className="hb-nota">Todavía no hay días terminados que comparar.</p>}
            <p className="hb-nota">La semana está en curso: solo días terminados y hasta el mismo día en las dos.</p>
          </div>
          <div>
            <h4>Últimos 30 días frente a los 90 anteriores</h4>
            {tend ? (
              <TablaComparativa actual={tend.ahora} anterior={tend.antes} cabeceras={['30 días', '90 días']}
                filas={[
                  ['Sesiones por semana', porSemana(tend.ahora, 'sesiones'), porSemana(tend.antes, 'sesiones'), unDecimal],
                  ['Tiempo por semana', porSemana(tend.ahora, 'duracionSeg'), porSemana(tend.antes, 'duracionSeg'), duracion],
                  ['Distancia por semana', porSemana(tend.ahora, 'distanciaM'), porSemana(tend.antes, 'distanciaM'), distancia],
                ]} />
            ) : <p className="hb-nota">Hacen falta al menos 14 días de datos en cada tramo.</p>}
          </div>
        </div>
      )}
    </section>
  )
}

export default function PorEjercicio({ sesiones, hoy, primera, rango, colores, actividad, onActividad, onAbrir }) {
  const { desde } = ventana(rango, hoy, primera)
  // El desplegable incluye todas las actividades, tengan o no sesiones en el rango
  const todas = useMemo(() => porActividad(sesiones).map((a) => a.actividad).sort((a, b) => a.localeCompare(b, 'es')), [sesiones])
  const masHecha = useMemo(() => porActividad(sesiones)[0]?.actividad, [sesiones])
  const elegida = todas.includes(actividad) ? actividad : masHecha
  const suyas = useMemo(() => sesiones.filter((s) => nombreActividad(s) === elegida), [sesiones, elegida])
  const lista = useMemo(() => enRango(suyas, desde, hoy), [suyas, desde, hoy])

  if (!elegida) return <p className="hb-estado">Todavía no hay entrenamientos.</p>

  const t = totales(lista)
  const porSemanas = periodos(suyas, 'semana', desde, hoy)
  const { mejor, peor } = mejorPeor(porSemanas)
  const racha = rachaSemanas(porSemanas)
  const semana = comparativaSemana(suyas, hoy, primera)
  const tend = tendencia(suyas, hoy, primera)
  const resumenSemana = (s) => s && `${diaCorto(s.inicio)} · ${s.sesiones} ses.`

  return (
    <div className="hb-ph">
      <header className="hb-tarjeta hb-franja">
        <label>
          Actividad{' '}
          <select className="hb-select" value={elegida} onChange={(e) => onActividad(e.target.value)}>
            {todas.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <h2 className="hb-oculto">{elegida}</h2>
        <p><span className="hb-punto" style={{ background: colores.color(elegida) }} /></p>
        <p className="hb-nota">Última vez: {diaLargo(suyas.at(-1).fecha)}</p>
        <p className="hb-rango">Del {diaLargo(desde)} al {diaLargo(hoy)}{inicioRango(rango, hoy, []) < desde && rango !== 'todo' && ' (desde el primer dato)'}</p>
      </header>

      <section className="hb-tira">
        <h3 className="hb-oculto">Cifras</h3>
        <div className="hb-cifras ej-principales">
          <Cifra valor={numero(t.sesiones)} texto={t.sesiones === 1 ? 'sesión' : 'sesiones'} />
          <Cifra valor={duracion(t.duracionSeg)} texto="tiempo total" />
          {t.distanciaM != null && <Cifra valor={distancia(t.distanciaM)} texto="distancia total" />}
          <Cifra valor={mejor ? duracion(mejor.duracionSeg) : SIN} texto="mejor semana" detalle={resumenSemana(mejor)} />
        </div>
        <dl className="ej-secundarias">
          {[
            ['Tiempo medio', duracion(t.mediaSeg)],
            ['Distancia media', distancia(t.mediaDistanciaM)],
            ['Calorías activas', calorias(t.kcal)],
            ['Pulso medio', pulso(t.fcMedia)],
            ['Peor semana con sesión', peor ? `${duracion(peor.duracionSeg)} (${diaCorto(peor.inicio)})` : SIN],
            ['Racha', `${semanas(racha.actual)} (mejor: ${semanas(racha.mejor)})`],
          ].map(([nombre, valor]) => <div key={nombre}><dt>{nombre}</dt><dd>{valor}</dd></div>)}
        </dl>
        <p className="hb-nota">Mejor y peor semana (por tiempo) cuentan semanas cerradas y enteras; la racha, semanas seguidas con alguna sesión.</p>
      </section>

      <Natacion lista={lista.filter(esNatacion)} color={colores.color(elegida)} onAbrir={onAbrir} />

      <Evolucion lista={suyas} rango={rango} desde={desde} hoy={hoy} color={colores.color(elegida)} onAbrir={onAbrir} />

      <Comparativas semana={semana} tend={tend} />

      <section className="hb-tarjeta">
        <h3>Sesiones</h3>
        <Sesiones key={`${elegida}-${rango}`} lista={lista} colores={colores} onAbrir={onAbrir} />
      </section>
    </div>
  )
}

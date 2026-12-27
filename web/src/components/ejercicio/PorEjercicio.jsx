import { useMemo, useState } from 'react'
import {
  comparativaSemana, enRango, esNatacion, mejorPeor, nombreActividad, periodos, porActividad, rachaSemanas, tendencia, totales, ventana,
} from '../../lib/ejercicio/calculo'
import {
  calorias, conSigno, diaCorto, diaLargo, distancia, duracion, nombrePeriodo, numero, pulso, SIN,
} from '../../lib/ejercicio/formato'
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

function Evolucion({ lista, desde, hoy }) {
  const [tipo, setTipo] = useState('semana')
  const trozos = periodos(lista, tipo, desde, hoy)
  const unidad = tipo === 'semana' ? 'semana' : 'mes'
  const grafica = (titulo, valor, formato, linea) => {
    const nombre = (p) => `${nombrePeriodo(tipo, p.inicio)}${p.enCurso ? ' (en curso)' : p.parcial ? ' (parcial)' : ''}`
    const datos = trozos.map((p) => {
      const v = valor(p)
      return {
        clave: p.inicio, corta: diaCorto(p.inicio), etiqueta: nombre(p), valor: v,
        texto: `${nombre(p)}: ${v == null ? SIN : formato(v)}`,
      }
    })
    return (
      <Grafica key={`${titulo}-${tipo}`} linea={linea} titulo={`${titulo} por ${unidad}`} mensual={tipo === 'mes'} datos={datos} formato={formato}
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
        <div className="hb-segmentos" role="group" aria-label="Agrupar por">
          <button aria-pressed={tipo === 'semana'} onClick={() => setTipo('semana')}>Semanas</button>
          <button aria-pressed={tipo === 'mes'} onClick={() => setTipo('mes')}>Meses</button>
        </div>
      </div>
      <div className="ej-evolucion">
        {grafica('Sesiones', (p) => p.sesiones, numero)}
        {grafica('Minutos', (p) => Math.round(p.duracionSeg / 60), (v) => `${numero(v)} min`)}
        {trozos.some((p) => p.distanciaM != null) && grafica('Distancia', (p) => p.distanciaM, distancia)}
        {trozos.some((p) => p.fcMedia != null) && grafica('Pulso medio', (p) => p.fcMedia, pulso, true)}
      </div>
    </section>
  )
}

export default function PorEjercicio({ sesiones, hoy, primera, rango, colores, actividad, onActividad }) {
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
        <p className="hb-grande"><strong>{numero(t.sesiones)}</strong><span>{t.sesiones === 1 ? 'sesión' : 'sesiones'} en el rango</span></p>
      </header>

      <section className="hb-tira">
        <h3 className="hb-oculto">Cifras</h3>
        <div className="hb-cifras">
          <Cifra valor={duracion(t.duracionSeg)} texto="tiempo total" />
          <Cifra valor={duracion(t.mediaSeg)} texto="tiempo medio" />
          <Cifra valor={distancia(t.distanciaM)} texto="distancia total" />
          <Cifra valor={distancia(t.mediaDistanciaM)} texto="distancia media" />
          <Cifra valor={calorias(t.kcal)} texto="calorías activas" />
          <Cifra valor={pulso(t.fcMedia)} texto="pulso medio" />
          <Cifra valor={mejor ? duracion(mejor.duracionSeg) : SIN} texto="mejor semana" detalle={resumenSemana(mejor)} />
          <Cifra valor={peor ? duracion(peor.duracionSeg) : SIN} texto="peor semana con sesión" detalle={resumenSemana(peor)} />
          <Cifra valor={semanas(racha.actual)} texto="racha actual" detalle={`mejor: ${semanas(racha.mejor)}`} />
        </div>
        <p className="hb-nota">Mejor y peor semana (por tiempo) cuentan semanas cerradas y enteras, y la peor solo las que tienen alguna sesión; la racha, semanas seguidas con alguna sesión.</p>
      </section>

      <section className="hb-tarjeta">
        <h3>Comparativas</h3>
        <div className="hb-comparativas">
          <div>
            <h4>Esta semana frente a la anterior</h4>
            {semana && semana.actual.sesiones === 0 && semana.anterior.sesiones === 0 ? (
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
      </section>

      <Evolucion lista={suyas} desde={desde} hoy={hoy} />

      <Natacion key={`${elegida}-${rango}`} lista={lista.filter(esNatacion)} />

      <section className="hb-tarjeta">
        <h3>Sesiones</h3>
        <Sesiones key={`${elegida}-${rango}`} lista={lista} colores={colores} />
      </section>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { comparativaAnterior, enRango, nombreActividad, periodos, porActividad, totales, ventana } from '../../lib/ejercicio/calculo'
import { calorias, conSigno, diaCorto, distancia, duracion, nombrePeriodo, numero, SIN } from '../../lib/ejercicio/formato'
import { agrupacionResumen } from '../../lib/ejercicio/vista'
import Cifra from '../habitos/Cifra'
import BarrasApiladas from './BarrasApiladas'
import Sesiones from './Sesiones'

const minutos = (n) => `${numero(n)} min`

// «+2 frente al periodo anterior», o «—» si a alguno le falta el dato
const diferencia = (actual, anterior, formato) => (actual == null || anterior == null
  ? SIN : conSigno(actual - anterior, formato))

export default function Resumen({ sesiones, hoy, primera, rango, colores, onAbrir }) {
  // La elección a mano vale para el rango en que se hizo; en otro, manda el suyo
  const [manual, setManual] = useState(null)
  const tipo = manual?.rango === rango ? manual.tipo : agrupacionResumen(rango)
  const setTipo = (t) => setManual({ rango, tipo: t })
  const { desde } = ventana(rango, hoy, primera)
  const lista = useMemo(() => enRango(sesiones, desde, hoy), [sesiones, desde, hoy])
  const t = totales(lista)
  const comparativa = comparativaAnterior(sesiones, rango, hoy, primera)
  // Una sola lista manda en el orden de la leyenda, la tabla y los tramos apilados
  const actividades = useMemo(() => porActividad(lista, (s) => colores.serie(nombreActividad(s))), [lista, colores])
  const trozos = useMemo(() => periodos(sesiones, tipo, desde, hoy), [sesiones, tipo, desde, hoy])

  const apilar = (valor) => trozos.map((p) => {
    const partes = new Map()
    for (const s of p.lista) {
      const serie = colores.serie(nombreActividad(s))
      partes.set(serie, (partes.get(serie) ?? 0) + valor(s))
    }
    for (const [k, v] of partes) partes.set(k, Math.round(v))
    return { clave: p.inicio, corta: diaCorto(p.inicio), nombre: nombrePeriodo(tipo, p.inicio), enCurso: p.enCurso, parcial: p.parcial, partes }
  })

  const c = comparativa?.disponible ? comparativa : null
  const frente = (campo, formato) => c && `${diferencia(c.actual[campo], c.anterior[campo], formato)} vs. anterior`
  const series = actividades.map((a) => a.actividad)
  const unidad = tipo === 'semana' ? 'semana' : 'mes'

  return (
    <>
      <section className="hb-tira">
        <h2 className="hb-oculto">Cifras del rango</h2>
        <div className="hb-cifras">
          <Cifra valor={numero(t.sesiones)} texto="entrenamientos" detalle={frente('sesiones')} />
          <Cifra valor={duracion(t.duracionSeg)} texto="tiempo total" detalle={frente('duracionSeg', duracion)} />
          <Cifra valor={distancia(t.distanciaM)} texto="distancia" detalle={frente('distanciaM', distancia)} />
          <Cifra valor={calorias(t.kcal)} texto="calorías activas" detalle={frente('kcal', calorias)} />
        </div>
        <p className="hb-nota">
          {c && `La comparación usa solo días terminados: del ${diaCorto(c.actual.desde)} al ${diaCorto(c.actual.hasta)} frente a del ${diaCorto(c.anterior.desde)} al ${diaCorto(c.anterior.hasta)}.`}
          {comparativa && !c && 'Sin comparación: el periodo anterior empieza antes del primer dato.'}
          {!comparativa && 'Con «Todo» no hay periodo anterior con el que comparar.'}
        </p>
      </section>

      <section className="hb-tarjeta">
        <div className="hb-fila">
          <h3>Entrenamientos por {unidad}</h3>
          <div className="hb-segmentos" role="group" aria-label="Agrupar por">
            <button aria-pressed={tipo === 'semana'} onClick={() => setTipo('semana')}>Semanas</button>
            <button aria-pressed={tipo === 'mes'} onClick={() => setTipo('mes')}>Meses</button>
          </div>
        </div>
        <ul className="hb-claves">
          {series.map((s) => <li key={s}><span className="hb-punto" style={{ background: colores.color(s) }} />{s}</li>)}
        </ul>
        <div className="ej-dos">
          <BarrasApiladas key={`n-${tipo}`} titulo={`Número de entrenamientos por ${unidad}`} datos={apilar(() => 1)}
            series={series} color={colores.color} formato={numero} mensual={tipo === 'mes'} />
          <BarrasApiladas key={`m-${tipo}`} titulo={`Minutos por ${unidad}`} datos={apilar((s) => s.duracionSeg / 60)}
            series={series} color={colores.color} formato={minutos} mensual={tipo === 'mes'} />
        </div>
      </section>

      <div className="ej-dos ej-dos--tarjetas">
        <section className="hb-tarjeta">
          <h3>Reparto por actividad</h3>
          {actividades.length === 0 ? <p className="hb-nota">Sin entrenamientos en este rango.</p> : (
            <div className="ej-ancha" tabIndex={0} role="region" aria-label="Reparto por actividad">
              <table className="hb-tabla">
                <thead>
                  <tr><th scope="col">Actividad</th><th scope="col">Sesiones</th><th scope="col">Tiempo</th><th scope="col">Media</th><th scope="col">% del tiempo</th></tr>
                </thead>
                <tbody>
                  {actividades.map((a) => (
                    <tr key={a.actividad}>
                      <th scope="row"><span className="hb-punto" style={{ background: colores.color(a.actividad) }} /> {a.actividad}</th>
                      <td>{a.sesiones}</td>
                      <td>{duracion(a.duracionSeg)}</td>
                      <td>{duracion(a.mediaSeg)}</td>
                      <td>{a.pct == null ? SIN : `${Math.round(a.pct * 100)} %`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="hb-tarjeta">
          <h3>Últimos entrenamientos</h3>
          <Sesiones key={rango} lista={lista} colores={colores} conActividad inicial={8} mas={8} onAbrir={onAbrir} />
        </section>
      </div>
    </>
  )
}

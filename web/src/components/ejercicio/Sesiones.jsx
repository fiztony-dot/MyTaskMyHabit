import { useState } from 'react'
import { nombreActividad } from '../../lib/ejercicio/calculo'
import { calorias, diaLargo, distancia, duracion, pulso } from '../../lib/ejercicio/formato'

const PASO = 10

/** Entrenamientos de más reciente a más antiguo, de diez en diez. */
export default function Sesiones({ lista, colores, conActividad }) {
  const [cuantas, setCuantas] = useState(PASO)
  if (lista.length === 0) return <p className="hb-nota">Sin entrenamientos en este rango.</p>
  const recientes = [...lista].reverse().slice(0, cuantas)
  return (
    <>
      <ul className="ej-sesiones">
        {recientes.map((s) => (
          <li key={`${s.origen}-${s.inicio}`}>
            <span className="ej-quien">
              {conActividad && <span className="hb-punto" style={{ background: colores.color(nombreActividad(s)) }} />}
              <strong>{conActividad ? nombreActividad(s) : diaLargo(s.fecha)}</strong>
              {conActividad && <span className="hb-nota">{diaLargo(s.fecha)}</span>}
            </span>
            <dl>
              <div><dt>Duración</dt><dd>{duracion(s.duracionSeg)}</dd></div>
              <div><dt>Distancia</dt><dd>{distancia(s.distanciaM)}</dd></div>
              <div><dt>Calorías</dt><dd>{calorias(s.kcalActivas)}</dd></div>
              <div><dt>Pulso medio</dt><dd>{pulso(s.fcMedia)}</dd></div>
            </dl>
          </li>
        ))}
      </ul>
      {lista.length > cuantas && (
        <button className="hb-boton" onClick={() => setCuantas(cuantas + PASO * 3)}>
          Ver más ({lista.length - cuantas} restantes)
        </button>
      )}
    </>
  )
}

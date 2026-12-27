import { useState } from 'react'
import { nombreActividad, recientes } from '../../lib/ejercicio/calculo'
import { calorias, diaLargo, distancia, duracion, pulso } from '../../lib/ejercicio/formato'

/**
 * Entrenamientos de más reciente a más antiguo: [inicial] y «Ver más» añade [mas]. Todos están ya
 * cargados: desplegar no pide nada.
 */
export default function Sesiones({ lista, colores, conActividad, inicial = 10, mas = 30, onAbrir }) {
  const [cuantas, setCuantas] = useState(inicial)
  if (lista.length === 0) return <p className="hb-nota">Sin entrenamientos en este rango.</p>
  const { visibles, restantes } = recientes(lista, cuantas)
  return (
    <>
      <ul className="ej-sesiones">
        {visibles.map((s) => (
          <li key={`${s.origen}-${s.inicio}`} className="ej-sesion">
            <span className="ej-quien">
              {conActividad && <span className="hb-punto" style={{ background: colores.color(nombreActividad(s)) }} />}
              {/* El botón se estira sobre toda la fila */}
              <button className="ej-abrir" onClick={() => onAbrir(s)}
                aria-label={`Ver la sesión: ${nombreActividad(s)}, ${diaLargo(s.fecha)}`}>
                {conActividad ? nombreActividad(s) : diaLargo(s.fecha)}
              </button>
              {conActividad && <span className="hb-nota">{diaLargo(s.fecha)}</span>}
              <span className="material-icons ej-flecha" aria-hidden="true">chevron_right</span>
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
      {restantes > 0 && (
        <button className="hb-boton" onClick={() => setCuantas(cuantas + mas)}>
          Ver más ({restantes} restantes)
        </button>
      )}
    </>
  )
}

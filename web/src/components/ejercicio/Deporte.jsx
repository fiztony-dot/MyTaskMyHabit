import { METRICAS } from '../../lib/ejercicio/modelo'
import Filas from './Filas'
import { Barras, SinSesiones } from './Resumen'
import Sesion from './Sesion'

function Evolucion({ evolucion, color, onMetrica, onSesion }) {
  const { metrica, puntos } = evolucion
  const densa = puntos.length > 8
  // Con muchos puntos solo se rotulan los extremos y el mejor; las fechas, salteadas
  const mejor = puntos.reduce((m, p, i) => (p.y < puntos[m].y ? i : m), 0)
  const rotulo = (i) => !densa || i === 0 || i === puntos.length - 1 || i === mejor
  const cada = Math.ceil(puntos.length / 6)
  return (
    <div>
      <div className="ej-metricas" role="group" aria-label="Métrica">
        {METRICAS.map((m) => <button key={m.clave} aria-pressed={m === metrica} onClick={() => onMetrica(m.clave)}>{m.l}</button>)}
      </div>
      <p className="ej-ayuda">{metrica.l}: {metrica.ayuda}</p>
      {puntos.length === 0 ? <p className="ej-nota">Sin datos de esta métrica en el periodo.</p> : (
        <>
          <div className={`ej-linea${densa ? ' ej-linea--densa' : ''}`} style={{ '--c': color }} role="group" aria-label={`Evolución de ${metrica.l}`}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline points={puntos.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} vectorEffect="non-scaling-stroke" />
            </svg>
            {puntos.map((p, i) => (
              <button key={p.sesion.id} className="ej-nodo" style={{ left: `${p.x}%`, top: `${p.y}%` }} aria-label={p.alt} title={p.alt} onClick={() => onSesion(p.sesion)}>
                <i />{rotulo(i) && <span>{p.v}</span>}
              </button>
            ))}
          </div>
          <div className="ej-fechas" aria-hidden="true">
            {puntos.map((p, i) => <span key={p.sesion.id}>{i % cada === 0 ? p.fecha : ''}</span>)}
          </div>
        </>
      )}
    </div>
  )
}

export default function Deporte({ vista, tipo, onMetrica, onSesion, onMes, onIrADatos, onPegar }) {
  const dia = tipo === 'dia'
  return (
    <>
      <div className="ej-deporte-cabeza">
        <div>
          <div className="ej-deporte-nombre" style={{ '--c': vista.color }}><span className="ej-punto" /><h2>{vista.nombre}</h2></div>
          <p className="ej-nota">{vista.sub}</p>
        </div>
        <div className="ej-cifras">
          {vista.cifras.map((c) => <div key={c.l}><div className="ej-numero">{c.v}</div><div>{c.l}</div></div>)}
        </div>
      </div>

      {dia ? <Sesion vista={vista} onSesion={onSesion} onIrADatos={onIrADatos} onPegar={onPegar} /> : (
        <>
          <div className="ej-marcas" role="group" aria-label="Marcas personales">
            {vista.marcas.map((m) => (
              <button key={m.l} className="ej-marca ej-pulsable" onClick={() => onSesion(m.sesion)}>
                <span><span className="ej-apagado">{m.l}</span><span className="ej-numero ej-marca-v">{m.v}</span></span>
                <span className="ej-marca-d">{m.d}</span>
              </button>
            ))}
          </div>
          {vista.filas.length === 0 && <SinSesiones texto="Sin sesiones de este deporte en el periodo." onIr={onIrADatos} />}
          <div className="ej-graficas">
            <div>
              <h2>{vista.titulo}</h2>
              <p className="ej-ayuda">{vista.ayuda}</p>
              <Barras barras={vista.barras} apretadas={vista.apretadas} color={vista.color}
                onElegir={(b) => (tipo === 'anio' ? onMes(b.desplazamiento) : onSesion(b.sesion))} />
            </div>
            {vista.evolucion && <Evolucion evolucion={vista.evolucion} color={vista.color} onMetrica={onMetrica} onSesion={onSesion} />}
          </div>
          {vista.filas.length > 0 && <Filas filas={vista.filas} onSesion={onSesion} />}
        </>
      )}
    </>
  )
}

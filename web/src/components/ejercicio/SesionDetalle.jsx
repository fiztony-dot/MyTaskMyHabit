import { useEffect, useRef } from 'react'
import { esNatacion, natacion, nombreActividad } from '../../lib/ejercicio/calculo'
import { calorias, diaLargo, distancia, duracion, numero, pulso, reloj, SIN } from '../../lib/ejercicio/formato'
import { comparaConMedia, flecha, horaLocal, vecinas } from '../../lib/ejercicio/vista'
import Cifra from '../habitos/Cifra'
import VerDatos from '../habitos/VerDatos'

const CLASES = { nado: 'Tramo nadando', parada: 'Descanso o pausa', otro: 'Otro' }
const cuenta = (n) => (n == null ? SIN : numero(n))

// La sesión de punta a punta: cada tramo ocupa lo que duró
function Dibujo({ s, n }) {
  if (n.segmentos.length === 0) return <p className="hb-nota">Esta sesión no trae tramos.</p>
  const fin = Math.max(s.duracionSeg ?? 0, ...n.segmentos.map((g) => g.desdeSeg + g.seg))
  const texto = (g) => `${CLASES[g.clase]}: de ${reloj(g.desdeSeg)} a ${reloj(g.desdeSeg + g.seg)} (${reloj(g.seg)})`
  return (
    <>
      <svg className="ej-tramos" width="100%" height="44" role="group" aria-label={`Tramos de la sesión del ${diaLargo(s.fecha)}`}>
        {n.segmentos.map((g) => (
          <rect key={g.desdeSeg} className={`ej-t-${g.clase} hb-foco`} x={`${(g.desdeSeg / fin) * 100}%`} width={`${(g.seg / fin) * 100}%`}
            y={g.clase === 'nado' ? 2 : 22} height={g.clase === 'nado' ? 40 : 20} tabIndex={0} role="img" aria-label={texto(g)}>
            <title>{texto(g)}</title>
          </rect>
        ))}
      </svg>
      <p className="ej-eje-tramos hb-nota"><span>0:00</span><span>{reloj(fin)}</span></p>
      <ul className="hb-claves">
        <li><span className="ej-muestra ej-muestra--nado" />Nadando (barra alta)</li>
        <li><span className="ej-muestra ej-muestra--parada" />Descanso o pausa (barra baja)</li>
      </ul>
      <VerDatos cabeceras={['Tramo', 'Desde', 'Duración']}
        filas={n.segmentos.map((g) => [g.desdeSeg, CLASES[g.clase], reloj(g.desdeSeg), reloj(g.seg)])} />
    </>
  )
}

// Solo el ritmo se juzga (menos es más rápido); el resto de diferencias no es ni bueno ni malo
function Diferencia({ fila }) {
  const { sentido } = fila.cambio
  const juicio = fila.ritmo && (sentido === 'sube' || sentido === 'baja') ? (sentido === 'baja' ? 'sube' : 'baja') : 'igual'
  return (
    <span className={`hb-tendencia--${juicio}`}>
      {flecha(fila.cambio)}
      {fila.ritmo && sentido === 'sube' && ' (más lento)'}
      {fila.ritmo && sentido === 'baja' && ' (más rápido)'}
    </span>
  )
}

/**
 * Una sesión. [todas]: el histórico, para la anterior y la siguiente; [enElRango]: las de su actividad en
 * el rango, para la media.
 */
export default function SesionDetalle({ sesion: s, todas, enElRango, color, onAtras, onCambiar }) {
  const titulo = useRef(null)
  // El foco entra en la pantalla nueva; al pasar a la anterior o la siguiente se queda en el botón
  useEffect(() => { titulo.current?.focus({ preventScroll: true }) }, [])
  const { anterior, siguiente } = vecinas(todas, s)
  const n = esNatacion(s) ? natacion(s) : null
  const hora = horaLocal(s)
  const media = comparaConMedia(s, enElRango)

  return (
    <div className="hb-ph">
      <div className="ej-navegacion">
        <button className="hb-boton" onClick={onAtras}>← Atrás</button>
        <button className="hb-boton" disabled={!anterior} onClick={() => onCambiar(anterior)}>‹ Sesión anterior</button>
        <button className="hb-boton" disabled={!siguiente} onClick={() => onCambiar(siguiente)}>Sesión siguiente ›</button>
      </div>

      <header className="hb-tarjeta">
        <h2 ref={titulo} tabIndex={-1} className="ej-quien">
          <span className="hb-punto" style={{ background: color }} />{nombreActividad(s)}
        </h2>
        <p className="hb-nota">{diaLargo(s.fecha)}{hora && `, ${hora}`} · {duracion(s.duracionSeg)}</p>
      </header>

      <section className="hb-tira">
        <h3 className="hb-oculto">Cifras de la sesión</h3>
        <div className="hb-cifras">
          <Cifra valor={duracion(s.duracionSeg)} texto="duración" />
          <Cifra valor={duracion(s.activoSeg)} texto="tiempo activo" />
          <Cifra valor={distancia(s.distanciaM)} texto="distancia" />
          <Cifra valor={calorias(s.kcalActivas)} texto="calorías activas" />
          <Cifra valor={calorias(s.kcalTotales)} texto="calorías totales" />
          <Cifra valor={pulso(s.fcMedia)} texto="pulso medio" />
          <Cifra valor={pulso(s.fcMaxima)} texto="pulso máximo" />
        </div>
      </section>

      {n && (
        <section className="hb-tarjeta">
          <h3>Natación</h3>
          <dl className="ej-datos">
            <div><dt>Ritmo /100 m</dt><dd>{reloj(n.ritmo)}</dd></div>
            <div><dt>Tramos</dt><dd>{cuenta(n.tramos)}</dd></div>
            <div><dt>Descansos</dt><dd>{cuenta(n.descansos)}</dd></div>
            <div><dt>En pausa</dt><dd>{duracion(n.pausaSeg)}</dd></div>
          </dl>
          <Dibujo s={s} n={n} />
        </section>
      )}

      <section className="hb-tarjeta">
        <h3>Frente a tu media de {nombreActividad(s)} en el rango</h3>
        {enElRango.length === 0 ? <p className="hb-nota">No hay sesiones de esta actividad en el rango.</p> : (
          <table className="hb-tabla hb-comparativa">
            <thead>
              <tr><td /><th scope="col">Esta sesión</th><th scope="col">Media<small>{enElRango.length} ses.</small></th><th scope="col">Diferencia</th></tr>
            </thead>
            <tbody>
              {media.map((f) => (
                <tr key={f.texto}>
                  <th scope="row">{f.texto}</th>
                  <td>{f.formato(f.valor)}</td>
                  <td>{f.formato(f.media)}</td>
                  <td><Diferencia fila={f} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}

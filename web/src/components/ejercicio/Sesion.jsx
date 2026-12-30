import Filas from './Filas'
import { SinSesiones } from './Resumen'

export default function Sesion({ vista, onSesion, onIrADatos, onPegar }) {
  const { detalle, anterior, siguiente, actual, filas } = vista
  return (
    <>
      {!actual && <SinSesiones texto="Sin sesiones de este deporte en este día." onIr={onIrADatos} />}
      {detalle?.tecnica.length > 0 && (
        <section aria-labelledby="ej-tecnica">
          <h2 id="ej-tecnica">Técnica</h2>
          <dl className="ej-tecnica">
            {detalle.tecnica.map((t) => <div key={t.l} className="ej-dato"><dt>{t.l}</dt><dd className="ej-numero">{t.v}</dd></div>)}
          </dl>
        </section>
      )}
      {detalle?.comparativa.length > 0 && (
        <section aria-labelledby="ej-media">
          <h2 id="ej-media">Frente a tu media en {vista.nombre.toLowerCase()}</h2>
          <ul className="ej-comparaciones">{detalle.comparativa.map((t) => <li key={t} className="ej-comparacion">{t}</li>)}</ul>
        </section>
      )}
      {detalle?.tiempo && (
        <section aria-labelledby="ej-tiempo">
          <h2 id="ej-tiempo">Tiempo de la sesión</h2>
          <p className="ej-ayuda">{detalle.tiempo.texto}</p>
          <div className="ej-tiempo" role="img" aria-label={detalle.tiempo.texto}>
            {detalle.tiempo.partes.map((t, i) => <span key={i} className={`ej-tramo--${t.clase}`} style={{ width: `${t.pct}%` }} />)}
          </div>
          <div className="ej-leyenda" aria-hidden="true">
            <span><i className="ej-tramo--nado" />Nadando</span>
            <span><i className="ej-tramo--descanso" />Descanso</span>
            <span><i className="ej-tramo--pausa" />Pausado en el borde</span>
          </div>
        </section>
      )}
      {detalle?.observaciones && (
        <details>
          <summary>Observaciones</summary>
          <p className="ej-observaciones">{detalle.observaciones}</p>
        </details>
      )}
      <div className="ej-saltos">
        {vista.nat && actual && onPegar && (
          <button className="ej-boton ej-pulsable" onClick={onPegar}>{actual.bit ? 'Corregir los datos pegando el texto' : 'Pegar los datos de esta natación'}</button>
        )}
        {anterior && <button className="ej-boton ej-pulsable" onClick={() => onSesion(anterior)}>‹ Sesión anterior</button>}
        {siguiente && <button className="ej-boton ej-pulsable" onClick={() => onSesion(siguiente)}>Sesión siguiente ›</button>}
      </div>
      {filas.length > 1 && <Filas filas={filas} actual={actual?.id} onSesion={onSesion} />}
    </>
  )
}

import { PERIODOS } from '../../lib/ejercicio/periodos'
import CabeceraModulo from '../layout/CabeceraModulo'

export default function Cabecera({ estado, p, puede, deporte, onResumen, onPeriodo, onMover, onActualizar, onPegar }) {
  return (
    <CabeceraModulo modulo="ejercicio">
      {deporte && (
        <nav className="ej-migas" aria-label="Ruta">
          <button className="ej-miga" onClick={onResumen}>Resumen</button>
          <span aria-hidden="true">›</span>
          <span style={{ color: 'var(--rd-tinta)' }}>{deporte}</span>
        </nav>
      )}
      <div className="ej-controles">
        <div className="ej-periodos" role="group" aria-label="Periodo">
          {PERIODOS.map(([clave, texto]) => (
            <button key={clave} aria-pressed={estado.periodo === clave} onClick={() => onPeriodo(clave)}>{texto}</button>
          ))}
        </div>
        <div className="ej-pasos">
          {puede.anterior
            ? <button className="ej-flecha ej-pulsable" aria-label="Periodo anterior" onClick={() => onMover(-1)}>‹</button>
            : <span className="ej-hueco" />}
          <span aria-live="polite">{p.etiqueta}</span>
          {puede.siguiente
            ? <button className="ej-flecha ej-pulsable" aria-label="Periodo siguiente" onClick={() => onMover(1)}>›</button>
            : <span className="ej-hueco" />}
          <button className="ej-flecha ej-pulsable" aria-label="Actualizar" title="Actualizar" onClick={onActualizar}>
            <span className="material-icons" aria-hidden="true">refresh</span>
          </button>
          {onPegar && <button className="ej-pegar ej-pulsable" onClick={onPegar}>Pegar natación</button>}
        </div>
      </div>
    </CabeceraModulo>
  )
}

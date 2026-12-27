import { PERIODOS } from '../../lib/ejercicio/periodos'

export default function Cabecera({ estado, p, puede, deporte, onResumen, onPeriodo, onMover, onActualizar }) {
  return (
    <header className="ej-cabeza">
      <div className="ej-titulo">
        <h1>Ejercicio</h1>
        {deporte && (
          <nav className="ej-migas" aria-label="Ruta">
            <button className="ej-miga" onClick={onResumen}>Resumen</button>
            <span aria-hidden="true">›</span>
            <span style={{ color: 'var(--rd-tinta)' }}>{deporte}</span>
          </nav>
        )}
      </div>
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
        </div>
      </div>
    </header>
  )
}

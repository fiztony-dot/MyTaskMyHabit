// El título y las pestañas van en la cabecera del módulo: aquí solo queda el de las pantallas de detalle
export default function Header({ title, onBack }) {
  if (!onBack) return null
  return (
    <div className="mm-titulo">
      <button type="button" className="btn-icon" onClick={onBack} aria-label="Volver">←</button>
      <h2>{title}</h2>
    </div>
  )
}

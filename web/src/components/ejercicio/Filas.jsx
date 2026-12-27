export default function Filas({ filas, actual, onSesion }) {
  return (
    <section aria-labelledby="ej-sesiones">
      <h2 id="ej-sesiones">Sesiones</h2>
      <div className="ej-lista">
        {filas.map((f) => (
          <button key={f.id} className="ej-fila ej-pulsable" aria-current={actual ? f.id === actual : undefined} onClick={() => onSesion(f.sesion)}>
            <span className="ej-fila-fecha">{f.fecha}</span>
            <span>{f.dur}</span>
            <span>{f.dist}</span>
            <span className="ej-apagado">{f.fc}</span>
            <span className="ej-apagado">{f.kcal}</span>
            <span className="ej-mas ej-apagado" aria-hidden="true">›</span>
          </button>
        ))}
      </div>
    </section>
  )
}

import { useState } from 'react'

/** Tabla que solo se construye al desplegarla (un mapa puede tener cientos de filas). */
export default function VerDatos({ cabeceras, filas }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <details className="hb-datos" onToggle={(e) => setAbierto(e.currentTarget.open)}>
      <summary>Ver datos</summary>
      {abierto && (
        <div className="hb-datos-scroll">
          <table className="hb-tabla">
            <thead><tr>{cabeceras.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>
              {filas.map(([clave, ...celdas]) => (
                <tr key={clave}>{celdas.map((c, i) => (i === 0 ? <th key={i} scope="row">{c}</th> : <td key={i}>{c}</td>))}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  )
}

export default function Cifra({ valor, texto, detalle }) {
  return (
    <div className="hb-cifra">
      <strong>{valor}</strong>
      <span>{texto}</span>
      {detalle && <small>{detalle}</small>}
    </div>
  )
}

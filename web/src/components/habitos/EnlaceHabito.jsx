import { Link } from 'react-router-dom'
import { urlHabito } from '../../lib/habitos/enlaces'

/** El nombre de un hábito, como enlace a su pestaña con el rango actual. */
export default function EnlaceHabito({ id, nombre, rango }) {
  return (
    <Link className="hb-enlace" to={urlHabito(id, rango)} aria-label={`Ver estadísticas de ${nombre}`}>{nombre}</Link>
  )
}

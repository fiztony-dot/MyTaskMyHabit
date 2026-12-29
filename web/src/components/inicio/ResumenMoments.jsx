import { Link } from 'react-router-dom'
import { api } from '../../moments/api'
import { guardarSesion, leerSesion } from '../../moments/sesion'
import { Cargando, Fallo, Nota, useCarga } from './comun'

const CUANTAS = 5

// Devuelve null si no hay sesión de OurMoments (o ha caducado: se olvida y se vuelve a pedir al entrar)
const pedir = async () => {
  const sesion = leerSesion()
  if (!sesion?.token) return null
  try {
    return (await api.memories(sesion.token)).memories
  } catch (error) {
    if (error.status !== 401) throw error
    guardarSesion(null)
    return null
  }
}

export function Vista({ datos, fallo, cargando, reintentar }) {
  if (cargando) return <Cargando />
  if (fallo) return <Fallo texto="No se han podido cargar los recuerdos." onReintentar={reintentar} />
  if (!datos) return <><Nota>Entra con tu usuario de OurMoments para ver los recuerdos de hoy.</Nota><Link className="in-boton" to="/moments">Entrar</Link></>

  const fotos = datos.flatMap((m) => m.photos.map((f) => ({ ...f, anio: m.year }))).slice(0, CUANTAS)
  if (!fotos.length) return <Nota>Sin recuerdos por hoy.</Nota>
  return (
    <>
      <p className="in-nota">Tal día como hoy</p>
      <div className="in-fotos">
        {fotos.map((f, i) => (
          <Link key={f.id} to={`/moments/foto/${i}`} state={{ photos: fotos }} aria-label={`Foto de ${f.anio}`}>
            <img src={f.thumbnailUrl} alt="" loading="lazy" />
            <span>{f.anio}</span>
          </Link>
        ))}
      </div>
    </>
  )
}

export default function ResumenMoments() {
  return <Vista {...useCarga(pedir)} />
}

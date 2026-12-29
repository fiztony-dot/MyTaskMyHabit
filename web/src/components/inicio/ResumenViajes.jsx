import { getLugares } from '../../api/lugares'
import { agruparPorPais, ciudadesContadas } from '../../lib/viajes/recuento'
import { Cargando, Fallo, Nota, useCarga } from './comun'

const pedir = () => getLugares().then((l) => l || [])

export default function ResumenViajes() {
  const { datos, fallo, cargando, reintentar } = useCarga(pedir)
  if (cargando) return <Cargando />
  if (fallo) return <Fallo texto="No se han podido cargar los lugares." onReintentar={reintentar} />
  if (!datos.length) return <Nota>Todavía no has añadido lugares.</Nota>

  // Como MyTravels al abrirlo: sin filtros y con el control en el año actual
  const anio = new Date().getFullYear()
  const paises = agruparPorPais(datos.filter((l) => l.anio == null || l.anio <= anio)).length
  const ciudades = ciudadesContadas(datos, { anio }).length
  return (
    <div className="in-totales">
      <p><strong>{paises}</strong><span>{paises === 1 ? 'país' : 'países'}</span></p>
      <p><strong>{ciudades}</strong><span>{ciudades === 1 ? 'ciudad' : 'ciudades'}</span></p>
    </div>
  )
}

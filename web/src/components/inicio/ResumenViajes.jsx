import { Link } from 'react-router-dom'
import { getLugares } from '../../api/lugares'
import { recuento } from '../../lib/viajes/recuento'
import { cuandoEs, proximoOUltimo } from '../../lib/viajes/proximo'
import MiniMapa from './MiniMapa'
import { Cargando, Fallo, Nota, useCarga } from './comun'

const pedir = () => getLugares().then((l) => l || [])

export function Vista({ datos, fallo, cargando, reintentar }) {
  if (cargando) return <Cargando />
  if (fallo) return <Fallo texto="No se han podido cargar los lugares." onReintentar={reintentar} />
  if (!datos.length) return <Nota>Todavía no has añadido lugares.</Nota>

  // La misma cuenta que la cabecera y las tarjetas de MyTravels
  const { paises, ciudades } = recuento(datos)
  const dato = proximoOUltimo(datos)
  const cuando = dato?.proximo ? cuandoEs(dato.lugar) : ''
  return (
    <>
      <div className="in-viaje">
        <Link to="/travel" className="in-mapa" aria-label="Abrir el mapa de MyTravels"><MiniMapa lugares={datos} /></Link>
        <div className="in-totales">
          <p><strong>{paises}</strong><span>{paises === 1 ? 'país' : 'países'}</span></p>
          <p><strong>{ciudades}</strong><span>{ciudades === 1 ? 'ciudad' : 'ciudades'}</span></p>
        </div>
      </div>
      {dato && (
        <p className="in-nota in-corta">
          {dato.proximo ? 'Próximo: ' : 'Último añadido: '}<strong>{dato.lugar.nombre || dato.lugar.pais_nombre}</strong>{cuando && `, ${cuando}`}
        </p>
      )}
    </>
  )
}

export default function ResumenViajes() {
  return <Vista {...useCarga(pedir)} />
}

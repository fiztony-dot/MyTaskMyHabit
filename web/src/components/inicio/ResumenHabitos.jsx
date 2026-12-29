import { useHabitos } from '../../hooks/useHabitos'
import { porcentajeGeneral } from '../../lib/habitos/calculo'
import { porCategoria } from '../../lib/habitos/estadisticas'
import { colorDe, DIAS_DESCARGA, tanto } from '../../lib/habitos/panel'
import { Barra, Cargando, Cifra, Fallo, Nota } from './comun'

// Las mismas llamadas que MyHabits con el rango de 30 días: las cifras no pueden diferir
export function Vista({ habitos, definiciones, desde, hoy, cargando, error, actualizar }) {
  if (error) return <Fallo texto={error} onReintentar={actualizar} />
  if (cargando) return <Cargando />

  const general = habitos.length ? porcentajeGeneral(habitos, hoy) : null
  if (general == null) return <Nota>Todavía no hay datos de los últimos 30 días.</Nota>

  const categorias = [...definiciones.categorias].sort((a, b) => a.orden - b.orden || a.id - b.id)
  return (
    <>
      <Cifra valor={tanto(general)}>de cumplimiento, últimos 30 días</Cifra>
      <div className="in-barras">
        {porCategoria(habitos, categorias, desde, hoy).filter((c) => c.pct != null).map((c) => (
          <Barra key={c.id ?? 'sin'} nombre={c.nombre} parte={c.pct} color={colorDe(c.nombre)} valor={tanto(c.pct)} />
        ))}
      </div>
    </>
  )
}

export default function ResumenHabitos() {
  return <Vista {...useHabitos('30d', DIAS_DESCARGA)} />
}

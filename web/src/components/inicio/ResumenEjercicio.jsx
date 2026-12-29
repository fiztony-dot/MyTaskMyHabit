import { leerNatacion, leerSesiones } from '../../api/ejercicio'
import { descargar } from '../../lib/ejercicio/carga'
import { duracion } from '../../lib/ejercicio/formato'
import { periodo } from '../../lib/ejercicio/periodos'
import { unir } from '../../lib/ejercicio/sesiones'
import { hoyLocal } from '../../lib/habitos/fechas'
import { Cargando, Cifra, Fallo, Nota, useCarga } from './comun'

const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

// Solo la semana en curso; la suma es la misma que hace MyExercise
const pedir = async () => {
  const hoy = hoyLocal()
  const p = periodo('semana', 0, hoy)
  const { sesiones, bitacora } = await descargar({ leerSesiones, leerNatacion }, p.desde, hoy)
  return { p, ...unir(sesiones, bitacora) }
}

const suma = (l) => l.reduce((t, s) => t + (s.durSeg ?? 0), 0)

export function Vista({ datos, fallo, cargando, reintentar }) {
  if (cargando) return <Cargando />
  if (fallo) return <Fallo texto="No se ha podido cargar el ejercicio." onReintentar={reintentar} />

  const { p, sesiones, deportes } = datos
  const semana = sesiones.filter((s) => s.fecha >= p.desde && s.fecha <= p.hasta)
  if (!semana.length) return <Nota>Sin entrenamientos esta semana.</Nota>

  const dias = p.dias.map((d) => semana.filter((s) => s.fecha === d))
  const maximo = Math.max(1, ...dias.map(suma))
  return (
    <>
      <Cifra valor={semana.length}>{semana.length === 1 ? 'entrenamiento' : 'entrenamientos'} esta semana, {duracion(suma(semana))}</Cifra>
      <div className="in-semana">
        {dias.map((l, i) => {
          const mayor = [...l].sort((a, b) => (b.durSeg ?? 0) - (a.durSeg ?? 0))[0]
          const texto = `${LETRAS[i]}: ${l.length ? duracion(suma(l)) : 'sin ejercicio'}`
          return (
            <span key={p.dias[i]} title={texto} aria-label={texto} role="img">
              <i style={mayor ? { height: `${Math.max(8, (suma(l) / maximo) * 100)}%`, background: deportes[mayor.sp].color } : undefined} />
              {LETRAS[i]}
            </span>
          )
        })}
      </div>
    </>
  )
}

export default function ResumenEjercicio() {
  return <Vista {...useCarga(pedir)} />
}

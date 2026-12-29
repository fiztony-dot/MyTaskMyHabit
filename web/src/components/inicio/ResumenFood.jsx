import { getCorrecciones, getDatos, mensajeDe } from '../../api/myfood'
import * as C from '../../lib/myfood/calc.js'
import { montar } from '../../lib/myfood/montar'
import { Barra, Cargando, Cifra, entero, Fallo, Nota, useCarga } from './comun'

const MACROS = [['Proteínas', 'proteinas', 'var(--rd-dep-nat)'], ['Hidratos', 'hidratos', 'var(--rd-dep-sen)'], ['Grasas', 'grasas', 'var(--rd-dep-fue)']]

const pedir = async () => {
  const [crudo, correcciones] = await Promise.all([getDatos(), getCorrecciones().then((r) => r.correcciones ?? []).catch(() => [])])
  return montar(crudo, correcciones).datos
}

const diaLargo = (f) => C.fecha(f).toLocaleDateString('es-ES', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })

export function Vista({ datos, fallo, cargando, reintentar }) {
  if (cargando) return <Cargando />
  if (fallo) return <Fallo texto={mensajeDe(fallo)} onReintentar={reintentar} />
  if (!datos) return <Nota>Todavía no ha llegado ningún envío del móvil.</Nota>

  const hoy = C.diaEnCurso(datos)
  // Si el móvil no ha enviado hoy, se enseña el último día que mandó, y se dice cuál es
  const dia = datos.hoy < hoy ? datos.hoy : hoy
  const viejo = dia !== hoy
  const r = C.resumen(datos, dia, dia, hoy)
  const kcal = r.kcalDe(dia)
  const meta = r.meta(dia)
  const queda = meta.kcal > 0 && kcal !== null ? Math.round(meta.kcal) - Math.round(kcal) : null

  return (
    <>
      {viejo && <p className="in-aviso" role="status">Datos del móvil del {diaLargo(dia)}, no de hoy.</p>}
      {kcal === null && <Nota>Sin nada anotado {viejo ? 'ese día' : 'hoy'}.{meta.kcal > 0 ? ` Objetivo: ${entero(meta.kcal)} kcal.` : ''}</Nota>}
      {kcal !== null && queda === null && <Cifra valor={entero(kcal)}>kcal anotadas, sin objetivo</Cifra>}
      {queda !== null && (
        <Cifra valor={entero(Math.abs(queda))}>
          {queda >= 0 ? `kcal ${viejo ? 'quedaban' : 'te quedan'} de ${entero(meta.kcal)}` : `kcal por encima de ${entero(meta.kcal)}`}
        </Cifra>
      )}
      {kcal !== null && (
        <div className="in-barras">
          {MACROS.map(([nombre, campo, color]) => {
            const v = r.total(campo).valor
            const m = meta[campo]
            return (
              <Barra key={campo} nombre={nombre} color={color} parte={v !== null && m > 0 ? v / m : 0}
                valor={v === null ? 'Sin datos' : m > 0 ? `${entero(v)} / ${entero(m)} g` : `${entero(v)} g`} />
            )
          })}
        </div>
      )}
    </>
  )
}

export default function ResumenFood() {
  return <Vista {...useCarga(pedir)} />
}

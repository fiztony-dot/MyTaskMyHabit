import { useLayoutEffect, useRef } from 'react'
import { getTareas } from '../../api/tareas'
import { getCategorias } from '../../api/categorias'
import { getIconColor } from '../../lib/iconColors'
import { agrupar, cuantasCaben } from '../../lib/tareasInicio'
import { Cargando, Cifra, Fallo, Nota, useCarga } from './comun'

const pedir = () => Promise.all([getTareas(), getCategorias().catch(() => [])])

/** La fecha solo hace falta en las atrasadas; en hoy y mañana, la hora. */
function cuando(t, grupo) {
  if (grupo !== 'atrasadas') return t.hora_limite?.substring(0, 5) ?? ''
  const [y, m, d] = t.fecha_limite.substring(0, 10).split('-').map(Number)
  const ahora = new Date()
  const dias = Math.round((Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()) - Date.UTC(y, m - 1, d)) / 86_400_000)
  return dias === 1 ? 'Ayer' : `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
}

/** Deja a la vista las filas que entran enteras y dice cuántas faltan. */
function ajustar(caja) {
  const filas = [...caja.querySelectorAll('li')]
  const grupos = [...caja.querySelectorAll('section')]
  const mas = caja.querySelector('.in-mas')
  for (const e of [...filas, ...grupos, mas]) e.hidden = false
  const arriba = caja.getBoundingClientRect().top
  const finales = filas.map((f) => f.getBoundingClientRect().bottom - arriba)
  const caben = cuantasCaben(finales, caja.clientHeight + 0.5, mas.offsetHeight)
  filas.forEach((f, i) => { f.hidden = i >= caben })
  for (const g of grupos) g.hidden = !g.querySelector('li:not([hidden])')
  mas.hidden = caben === filas.length
  mas.textContent = `y ${filas.length - caben} más`
}

function Grupos({ grupos, colorDe }) {
  const caja = useRef(null)
  useLayoutEffect(() => {
    const e = caja.current
    const medir = () => ajustar(e)
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(e)
    // Con la letra definitiva las filas pueden medir otra cosa
    document.fonts?.ready.then(medir)
    return () => observador.disconnect()
  })
  return (
    <div className="in-grupos" ref={caja}>
      {grupos.map((g) => (
        <section key={g.clave} className={g.clave === 'atrasadas' ? 'in-atrasada' : undefined}>
          <h3>{g.titulo}</h3>
          <ul className="in-lista">
            {g.tareas.map((t) => (
              <li key={t.id}>
                <i style={{ background: colorDe(t, g.clave) }} />
                <span className="in-corta" title={t.titulo}>{t.titulo}</span>
                <small>{cuando(t, g.clave)}</small>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="in-mas" hidden />
    </div>
  )
}

export function Vista({ datos, fallo, cargando, reintentar }) {
  if (cargando) return <Cargando />
  if (fallo) return <Fallo texto="No se han podido cargar las tareas." onReintentar={reintentar} />

  const [tareas, categorias] = datos
  const grupos = agrupar(tareas)
  if (!grupos.length) return <Nota>Nada pendiente para hoy ni mañana</Nota>

  const cuantas = (clave) => grupos.find((g) => g.clave === clave)?.tareas.length ?? 0
  const hoy = cuantas('hoy')
  const atrasadas = cuantas('atrasadas')
  const colorDe = (t, grupo) => {
    if (grupo === 'atrasadas') return 'var(--rd-baja)'
    const cat = categorias.find((c) => c.id === t.categoria_id)
    return cat ? getIconColor(cat.icono) : 'var(--rd-trazo)'
  }

  return (
    <>
      {hoy > 0 && <Cifra valor={hoy}>para hoy{atrasadas > 0 ? ` y ${atrasadas} ${atrasadas === 1 ? 'atrasada' : 'atrasadas'}` : ''}</Cifra>}
      {hoy === 0 && atrasadas > 0 && <Cifra valor={atrasadas}>{atrasadas === 1 ? 'atrasada' : 'atrasadas'}; nada para hoy</Cifra>}
      {hoy === 0 && atrasadas === 0 && <Nota>Nada para hoy ni atrasado.</Nota>}
      <Grupos grupos={grupos} colorDe={colorDe} />
    </>
  )
}

export default function ResumenTareas() {
  return <Vista {...useCarga(pedir)} />
}

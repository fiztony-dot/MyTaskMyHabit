import { useMemo } from 'react'
import { celdasMes, lecturaMes, mensualPorHabito, ordenarPorHabito, rotuloMes } from '../../lib/habitos/estadisticas'
import { formatear } from '../../lib/habitos/fechas'
import Barras from './Barras'
import EnlaceHabito from './EnlaceHabito'
import VerDatos from './VerDatos'
import { marcaDe, tanto } from './comun'

const mesYAnio = (f) => formatear(f, { month: 'short', year: 'numeric' }).replace('.', '')

function Tarjeta({ h, color, rango }) {
  return (
    <li className="hb-tarjeta">
      <div className="hb-mh-nombre">
        <span className="hb-punto" style={{ background: color }} />
        <span className="hb-nombre" title={h.nombre}><EnlaceHabito id={h.id} nombre={h.nombre} rango={rango} /></span>
        {h.pausado && <span className="hb-etiqueta hb-etiqueta--neutra">En pausa</span>}
      </div>
      <p className="hb-mh-pct">
        <strong>{tanto(h.pct)}</strong>
        <span className="hb-nota">{h.sinDatos ? 'sin periodos cerrados' : 'en el rango'}</span>
      </p>
      <Barras mensual compacta navegable sinTabla color={color} maximo={100} formato={(v) => `${v} %`}
        titulo={`${h.nombre}: cumplimiento mensual`} cabecera={<span className="hb-oculto">{h.nombre}: cumplimiento mensual</span>}
        datos={h.meses.map((m) => ({
          clave: m.inicio,
          etiqueta: mesYAnio(m.inicio),
          texto: lecturaMes(h, m),
          valor: m.valor == null ? null : Math.round(m.valor * 100),
          rotulo: rotuloMes(m),
          pausa: m.enPausa > 0,
          marca: marcaDe(m),
        }))} />
    </li>
  )
}

/** Una mini-gráfica mensual por hábito, activo o en pausa. */
export default function PanelPorHabito({ habitos, categorias, colores, desde, hoy, rango, parciales, orden, onOrden }) {
  const lista = useMemo(() => mensualPorHabito(habitos, desde, hoy), [habitos, desde, hoy])
  const grupos = useMemo(() => ordenarPorHabito(lista, categorias, orden), [lista, categorias, orden])
  const colorDe = (h) => colores.get(h.categoriaId) ?? colores.get(null)
  const enOrden = grupos.flatMap((g) => g.habitos)
  return (
    <section className="hb-tarjeta hb-ancho">
      <div className="hb-fila">
        <h3>Cumplimiento mensual por hábito</h3>
        <select className="hb-select" aria-label="Orden de los hábitos" value={orden} onChange={(e) => onOrden(e.target.value)}>
          <option value="categoria">Por categoría</option>
          <option value="peor">Peor primero</option>
        </select>
      </div>
      <p className="hb-nota">
        Cada barra es el % de periodos cumplidos del mes: días, semanas o meses según el hábito. Si alguno se quedó a
        medias, cuenta la parte hecha.
      </p>
      {parciales && <p className="hb-nota">Los meses de los extremos son parciales.</p>}
      {grupos.map((g) => (
        <div key={g.id ?? 'sin'}>
          {g.nombre && (
            <h4 className="hb-mh-categoria">
              <span className="hb-punto" style={{ background: colores.get(g.id) }} />{g.nombre}
            </h4>
          )}
          <ul className="hb-mh-cuadricula">
            {g.habitos.map((h) => <Tarjeta key={h.id} h={h} color={colorDe(h)} rango={rango} />)}
          </ul>
        </div>
      ))}
      <div className="hb-mh-datos">
        <VerDatos cabeceras={['Hábito', 'Mes', 'Evaluables', 'Cumplidos', 'En pausa', '%']}
          filas={enOrden.flatMap((h) => {
            const enlace = <EnlaceHabito id={h.id} nombre={h.nombre} rango={rango} />
            const suma = (campo) => h.meses.reduce((t, m) => t + m[campo], 0)
            return [
              [`${h.id}-rango`, enlace, 'En el rango', suma('total'), suma('cumplidos'), suma('enPausa'), h.sinDatos ? '—' : tanto(h.pct)],
              ...h.meses.map((m) => [`${h.id}-${m.inicio}`, enlace, mesYAnio(m.inicio), ...celdasMes(m)]),
            ]
          })} />
      </div>
    </section>
  )
}

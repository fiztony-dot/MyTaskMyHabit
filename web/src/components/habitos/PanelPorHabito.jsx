import { useMemo } from 'react'
import { unidadPeriodo } from '../../lib/habitos/calculo'
import { mensualPorHabito, ordenarPorHabito } from '../../lib/habitos/estadisticas'
import { formatear } from '../../lib/habitos/fechas'
import Barras from './Barras'
import EnlaceHabito from './EnlaceHabito'
import VerDatos from './VerDatos'
import { tanto } from './comun'

const mesYAnio = (f) => formatear(f, { month: 'short', year: 'numeric' }).replace('.', '')

/** «mar 2026: 12 de 31 días · 39 %». Los números son los periodos del mes cumplidos al 100 %. */
function textoMes(h, m) {
  const mes = `${mesYAnio(m.inicio)}${m.enCurso ? ' (en curso)' : ''}`
  if (m.valor == null) return `${mes}: sin datos`
  return `${mes}: ${m.cumplidos} de ${m.total} ${unidadPeriodo(h.frecuencia, m.total)} · ${Math.round(m.valor * 100)} %`
}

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
          texto: textoMes(h, m),
          valor: m.valor == null ? null : Math.round(m.valor * 100),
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
        <VerDatos cabeceras={['Hábito', 'Rango', ...(lista[0]?.meses.map((m) => mesYAnio(m.inicio)) ?? [])]}
          filas={enOrden.map((h) => [
            h.id, <EnlaceHabito id={h.id} nombre={h.nombre} rango={rango} />, tanto(h.pct),
            ...h.meses.map((m) => (m.valor == null ? '—' : `${Math.round(m.valor * 100)} %`)),
          ])} />
      </div>
    </section>
  )
}

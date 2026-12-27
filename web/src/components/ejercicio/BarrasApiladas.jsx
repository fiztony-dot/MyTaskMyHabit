import { useCallback, useState } from 'react'
import { etiquetasEje } from '../../lib/ejercicio/ejes'
import { etiquetasMensuales } from '../../lib/habitos/ejes'
import { useAncho } from '../habitos/useAncho'
import VerDatos from '../habitos/VerDatos'

const ALTO = 140
const ARRIBA = 8
const MARGEN = 4 // a los lados, para que la última barra no quede al borde

// El tope del eje, redondeado hacia arriba: 596 → 600
const redondo = (n) => {
  if (n <= 10) return n
  const paso = 10 ** Math.floor(Math.log10(n)) / 2
  return Math.ceil(n / paso) * paso
}

/**
 * Barras apiladas por actividad. [datos]: { clave, corta, nombre, enCurso, parcial, partes: Map serie → valor }.
 * Una sola parada de tabulador: las flechas pasan de una barra a otra y el texto se lee debajo.
 */
export default function BarrasApiladas({ titulo, datos, series, color, formato, mensual }) {
  const [ref, ancho] = useAncho()
  const [activa, setActiva] = useState(null)
  const [parada, setParada] = useState(null)
  const alFinal = useCallback((el) => { if (el) el.scrollLeft = el.scrollWidth }, [ancho, datos.length])

  const total = (d) => [...d.partes.values()].reduce((t, v) => t + v, 0)
  const max = redondo(Math.max(1, ...datos.map(total)))
  // La marca central solo si es un número entero
  const marcas = [0, ...(max % 2 === 0 || max > 20 ? [Math.round(max / 2)] : []), max]
  const anchoEje = Math.max(...marcas.map((m) => formato(m).length)) * 6 + 6
  // Las barras se reparten el ancho; solo hay desplazamiento si no caben
  const visible = Math.max(ancho - anchoEje - 4, 0)
  const paso = Math.min(Math.max((visible - 2 * MARGEN) / datos.length, 4), 48)
  const anchoBarra = Math.max(paso * 0.7, Math.min(paso - 1, 4))
  const anchoTotal = datos.length * paso
  const y = (v) => ALTO - (v / max) * (ALTO - ARRIBA)
  const fechas = etiquetasEje(datos.length, paso, Math.max(0, anchoTotal + MARGEN - visible))
  const meses = mensual && paso >= 14 ? etiquetasMensuales(datos.map((d) => d.clave), paso) : null
  const enTabulador = Math.min(parada ?? datos.length - 1, datos.length - 1)

  const marca = (d) => (d.enCurso ? ' (en curso)' : d.parcial ? ' (parcial)' : '')
  const lectura = (d) => {
    const partes = series.filter((s) => d.partes.get(s) > 0).map((s) => `${s} ${formato(d.partes.get(s))}`)
    return `${d.nombre}${marca(d)}: ${partes.length ? `${formato(total(d))} · ${partes.join(', ')}` : 'sin entrenamientos'}`
  }
  const teclas = (e, i) => {
    const destino = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: datos.length - 1 }[e.key]
    if (destino === undefined || destino < 0 || destino >= datos.length) return
    e.preventDefault()
    e.currentTarget.closest('svg').querySelectorAll('.hb-foco')[destino].focus()
  }

  return (
    <figure className="hb-grafico">
      <figcaption>{titulo}</figcaption>
      <div className="hb-con-eje" ref={ref}>
        <svg width={anchoEje} height={ALTO + 28} aria-hidden="true">
          {marcas.map((m) => <text key={m} className="hb-eje-texto" x={anchoEje - 4} y={y(m) + 3} textAnchor="end">{formato(m)}</text>)}
        </svg>
        <div className="hb-scroll-x" ref={alFinal}>
          <svg width={Math.ceil(anchoTotal + 2 * MARGEN)} height={ALTO + 28} role="group" aria-label={titulo} onMouseLeave={() => setActiva(null)}>
            <g transform={`translate(${MARGEN} 0)`}>
            {marcas.map((m) => <line key={m} className={m === 0 ? 'hb-eje' : 'hb-guia'} x1="0" x2={anchoTotal} y1={y(m)} y2={y(m)} />)}
            {datos.map((d, i) => {
              const x = i * paso + (paso - anchoBarra) / 2
              const centro = i * paso + paso / 2
              const trozos = series.filter((s) => d.partes.get(s) > 0)
              let base = 0
              const fecha = fechas.get(i)
              return (
                <g key={d.clave}>
                  {trozos.map((s, n) => {
                    const abajo = y(base)
                    base += d.partes.get(s)
                    const arriba = y(base)
                    // 2 px de superficie entre tramos, para que no dependan solo del color
                    const alto = Math.max(abajo - arriba - (n > 0 ? 2 : 0), 1)
                    const r = n === trozos.length - 1 ? Math.min(4, alto, anchoBarra / 2) : 0
                    return (
                      <path key={s} className={d.enCurso ? 'ej-tramo ej-tramo--curso' : 'ej-tramo'} style={{ fill: color(s) }}
                        d={`M${x},${arriba + alto}V${arriba + r}q0,${-r} ${r},${-r}h${anchoBarra - 2 * r}q${r},0 ${r},${r}V${arriba + alto}Z`} />
                    )
                  })}
                  {d.enCurso && (
                    <rect className="ej-en-curso" x={x - 1.5} y={Math.min(y(total(d)), ALTO - 14) - 2}
                      width={anchoBarra + 3} height={ALTO - Math.min(y(total(d)), ALTO - 14) + 2} rx="4" />
                  )}
                  <rect x={i * paso} y="0" width={paso} height={ALTO} fill="transparent" className="hb-foco" role="img"
                    aria-label={lectura(d)} tabIndex={i === enTabulador ? 0 : -1}
                    onFocus={(e) => { setParada(i); if (e.target.matches(':focus-visible')) setActiva(d.clave) }} onBlur={() => setActiva(null)}
                    onMouseEnter={() => setActiva(d.clave)} onMouseLeave={() => setActiva(null)} onKeyDown={(e) => teclas(e, i)}>
                    <title>{lectura(d)}</title>
                  </rect>
                  {meses ? (
                    <>
                      <text className="hb-eje-texto" x={centro} y={ALTO + 13} textAnchor="middle">{meses[i].arriba}</text>
                      <text className="hb-eje-texto" x={centro} y={ALTO + 25} textAnchor="middle">{meses[i].abajo}</text>
                    </>
                  ) : fecha && (
                    <>
                      <text className="hb-eje-texto" {...fecha} y={ALTO + 13}>{d.corta}</text>
                      <text className="hb-eje-texto" {...fecha} y={ALTO + 25}>{d.enCurso ? 'en curso' : d.clave.slice(0, 4)}</text>
                    </>
                  )}
                </g>
              )
            })}
            </g>
          </svg>
        </div>
      </div>
      <p className="hb-lectura" aria-hidden="true">{activa && lectura(datos.find((d) => d.clave === activa) ?? datos.at(-1))}</p>
      <VerDatos cabeceras={['Periodo', 'Total', ...series]}
        filas={[...datos].reverse().map((d) => [
          d.clave, `${d.nombre}${marca(d)}`, formato(total(d)),
          ...series.map((s) => (d.partes.get(s) > 0 ? formato(d.partes.get(s)) : '—')),
        ])} />
    </figure>
  )
}

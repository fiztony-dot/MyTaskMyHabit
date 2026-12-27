import { useCallback, useState } from 'react'
import { etiquetasMensuales } from '../../lib/habitos/ejes'
import { useAncho } from './useAncho'
import VerDatos from './VerDatos'

const ALTO = 112
const ARRIBA = 14
/** Por encima, la barra se recorta y lleva su cifra. */
export const TOPE_EJE = 3

/** El máximo del eje: nunca menos de 100 % ni más de 300 %. */
export const topeDelEje = (datos) => Math.min(Math.max(1, ...datos.map((d) => d.real ?? 0)), TOPE_EJE)

const porCien = (v) => `${Math.round(v * 100)} %`
// Barra con las esquinas de arriba redondeadas, entre dos alturas
const barra = (x, ancho, arriba, abajo, r) => (
  `M${x},${abajo}V${arriba + r}q0,${-r} ${r},${-r}h${ancho - 2 * r}q${r},0 ${r},${r}V${abajo}Z`)

/**
 * Cumplimiento real por semana o por mes: ámbar por debajo del 100 %, el exceso en un tono más oscuro
 * y las pausas rayadas. [datos]: resultadosPorPeriodo con etiqueta, corta, texto, cumplimiento y
 * valorReal. [enCurso] solo sale en la tabla.
 */
export default function GraficaPeriodos({ datos, enCurso, titulo, mensual }) {
  const [ref, ancho] = useAncho()
  const [activa, setActiva] = useState(null)
  const [parada, setParada] = useState(null)
  const alFinal = useCallback((el) => { if (el) el.scrollLeft = el.scrollWidth }, [ancho, datos.length])
  const filas = [...(enCurso ? [enCurso] : []), ...[...datos].reverse()]
  const tabla = (
    <VerDatos cabeceras={['Periodo', 'Cumplimiento', 'Valor real', 'Estado']}
      filas={filas.map((d) => [d.clave, d.etiqueta, d.cumplimiento, d.valorReal, d.estado])} />
  )
  if (datos.length === 0) return <><p className="hb-vacio-mini">{titulo}: sin periodos cerrados en este rango.</p>{enCurso && tabla}</>

  const tope = topeDelEje(datos)
  const y = (v) => ALTO - (v / tope) * (ALTO - ARRIBA)
  const anchoEje = porCien(tope).length * 6 + 6
  const paso = Math.min(Math.max(Math.floor((ancho - anchoEje - 4) / datos.length), ancho >= 360 ? 9 : 16), 48)
  const anchoBarra = Math.max(paso - 8, Math.min(8, paso - 3))
  const total = datos.length * paso
  const cada = Math.ceil(44 / paso)
  const conTexto = datos.map((_, i) => i).filter((i) => (datos.length - 1 - i) % cada === 0)
  const anios = new Map(conTexto.map((i, n) => {
    const anio = datos[i].clave.slice(0, 4)
    return [i, n === 0 || anio !== datos[conTexto[n - 1]].clave.slice(0, 4) ? anio : '']
  }))
  const meses = mensual ? etiquetasMensuales(datos.map((d) => d.clave), paso) : null

  // Una sola parada de tabulador: las flechas pasan de una barra a otra
  const enTabulador = Math.min(parada ?? datos.length - 1, datos.length - 1)
  const teclas = (e, i) => {
    const destino = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: datos.length - 1 }[e.key]
    if (destino === undefined || destino < 0 || destino >= datos.length) return
    e.preventDefault()
    e.currentTarget.closest('svg').querySelectorAll('.hb-foco')[destino].focus()
  }

  return (
    <figure className="hb-grafico">
      <figcaption>{titulo} · línea: 100 %</figcaption>
      <div className="hb-con-eje" ref={ref}>
        <svg width={anchoEje} height={ALTO + 28} aria-hidden="true">
          <text className="hb-eje-texto" x={anchoEje - 4} y={ALTO + 3} textAnchor="end">0 %</text>
          <text className="hb-eje-texto" x={anchoEje - 4} y={y(1) + 3} textAnchor="end">100 %</text>
          {/* Si el máximo queda pegado al 100 %, su cifra sube para no taparse */}
          {tope > 1.005 && <text className="hb-eje-texto" x={anchoEje - 4} y={Math.min(y(tope), y(1) - 10) + 3} textAnchor="end">{porCien(tope)}</text>}
        </svg>
        <div className="hb-scroll-x" ref={alFinal}>
          <svg width={total} height={ALTO + 28} role="group" aria-label={titulo}>
            <defs>
              <pattern id="hb-trama-barras" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line className="hb-trama" x1="1" x2="1" y1="0" y2="5" />
              </pattern>
            </defs>
            <line className="hb-eje" x1="0" x2={total} y1={ALTO} y2={ALTO} />
            {datos.map((d, i) => {
              const x = i * paso + (paso - anchoBarra) / 2
              const centro = i * paso + paso / 2
              const fecha = centro < 20 ? { x: 0, textAnchor: 'start' }
                : centro > total - 20 ? { x: total, textAnchor: 'end' } : { x: centro, textAnchor: 'middle' }
              const radio = (alto) => Math.min(4, alto, anchoBarra / 2)
              // Al menos 3 px: un 0 % deja su marca y no parece una semana vacía
              const alto = d.real == null ? 0 : Math.max(ALTO - y(Math.min(d.real, 1)), d.estado === 'fallada' ? 3 : 0)
              const cima = y(Math.min(d.real ?? 0, tope))
              return (
                <g key={d.clave}>
                  {d.estado === 'pausa' && <rect className="hb-g-pausa" x={x} y={y(1)} width={anchoBarra} height={ALTO - y(1)} />}
                  {alto > 0 && (
                    <path className={d.estado === 'fallada' ? 'hb-g-fallada' : 'hb-barra'}
                      d={barra(x, anchoBarra, ALTO - alto, ALTO, d.estado === 'superada' ? 0 : radio(alto))} />
                  )}
                  {d.estado === 'superada' && <path className="hb-g-exceso" d={barra(x, anchoBarra, cima, y(1), radio(y(1) - cima))} />}
                  {d.real > TOPE_EJE && <text className="hb-eje-texto hb-g-recorte" {...fecha} y={ARRIBA - 4}>▲ {porCien(d.real)}</text>}
                  <rect x={i * paso} y="0" width={paso} height={ALTO} fill="transparent" className="hb-foco" role="img" aria-label={d.texto}
                    tabIndex={i === enTabulador ? 0 : -1}
                    onFocus={() => { setActiva(d.clave); setParada(i) }} onBlur={() => setActiva(null)}
                    onMouseEnter={() => setActiva(d.clave)} onMouseLeave={() => setActiva(null)} onKeyDown={(e) => teclas(e, i)}>
                    <title>{d.texto}</title>
                  </rect>
                  {meses ? (
                    <>
                      <text className="hb-eje-texto" x={centro} y={ALTO + 13} textAnchor="middle">{meses[i].arriba}</text>
                      <text className="hb-eje-texto" x={centro} y={ALTO + 25} textAnchor="middle">{meses[i].abajo}</text>
                    </>
                  ) : anios.has(i) && (
                    <>
                      <text className="hb-eje-texto" {...fecha} y={ALTO + 13}>{d.corta}</text>
                      <text className="hb-eje-texto" {...fecha} y={ALTO + 25}>{anios.get(i)}</text>
                    </>
                  )}
                </g>
              )
            })}
            <line className="hb-g-cien" x1="0" x2={total} y1={y(1)} y2={y(1)} />
          </svg>
        </div>
      </div>
      <p className="hb-lectura" aria-hidden="true">{datos.find((d) => d.clave === activa)?.texto}</p>
      {tabla}
    </figure>
  )
}

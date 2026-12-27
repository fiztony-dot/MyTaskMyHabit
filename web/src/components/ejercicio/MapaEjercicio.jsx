import { useLayoutEffect, useRef, useState } from 'react'
import { bloquesMeses } from '../../lib/habitos/ejes'
import { useAncho } from '../habitos/useAncho'

const EJE = 16
const CABECERA = 16
const HUECO = 2
const ENTRE_MESES = 6

/**
 * El mapa de calor de Hábitos (mismos bloques y colores), recorrible con el teclado: una sola parada de
 * tabulador, flechas por días y semanas, y el detalle del día escrito debajo.
 */
export default function MapaEjercicio({ fechas, clase, texto, titulo }) {
  const [ref, ancho] = useAncho()
  const scroll = useRef(null)
  const [parada, setParada] = useState(null)
  const [leida, setLeida] = useState(null)
  const bloques = bloquesMeses(fechas)
  const columnas = bloques.reduce((t, b) => t + b.columnas, 0)
  const huecos = Math.max(bloques.length - 1, 0) * ENTRE_MESES
  const celda = Math.min(Math.max(Math.floor((ancho - huecos) / Math.max(columnas, 1) - HUECO), 12), 22)
  const x = (b, i, col) => (b.inicio + col) * (celda + HUECO) + i * ENTRE_MESES
  const total = columnas * (celda + HUECO) + huecos
  const altura = CABECERA + 7 * (celda + HUECO)
  const enTabulador = fechas.includes(parada) ? parada : fechas.at(-1)

  useLayoutEffect(() => { if (scroll.current) scroll.current.scrollLeft = scroll.current.scrollWidth }, [ancho, fechas.length])

  const teclas = (e) => {
    const i = fechas.indexOf(enTabulador)
    const destino = { ArrowUp: i - 1, ArrowDown: i + 1, ArrowLeft: i - 7, ArrowRight: i + 7, Home: 0, End: fechas.length - 1 }[e.key]
    if (destino === undefined) return
    e.preventDefault()
    if (destino < 0 || destino >= fechas.length) return
    e.currentTarget.querySelector(`[data-fecha="${fechas[destino]}"]`)?.focus()
  }

  return (
    <>
      <div className="hb-con-eje">
        <svg width={EJE} height={altura} aria-hidden="true">
          {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d, i) => (
            <text key={d} className="hb-eje-texto" x="0" y={CABECERA + i * (celda + HUECO) + celda / 2 + 3}>{d}</text>
          ))}
        </svg>
        <div className="hb-mapa" ref={ref}>
          <div className="hb-scroll-x" ref={scroll}>
            {ancho > 0 && (
              <svg width={Math.floor(total)} height={altura} role="group" aria-label={titulo} onKeyDown={teclas}>
                {bloques.map((b, i) => {
                  const anchoBloque = b.columnas * (celda + HUECO)
                  const ultimo = i === bloques.length - 1
                  return (
                    <g key={b.mes}>
                      {(anchoBloque >= b.texto.length * 5.5 || (ultimo && i > 0)) && (
                        <text className="hb-eje-texto" y="10" x={ultimo && anchoBloque < 34 ? total : x(b, i, 0)}
                          textAnchor={ultimo && anchoBloque < 34 ? 'end' : 'start'}>{b.texto}</text>
                      )}
                      {i > 0 && <line className="hb-separa-mes" x1={x(b, i, 0) - ENTRE_MESES / 2 - HUECO / 2}
                        x2={x(b, i, 0) - ENTRE_MESES / 2 - HUECO / 2} y1={CABECERA} y2={altura} />}
                      {b.celdas.map((c) => (
                        <rect key={c.fecha} data-fecha={c.fecha} className={`hb-dia-mapa ej-celda ${clase(c.fecha)}`} rx="3"
                          x={x(b, i, c.col) + 0.5} y={CABECERA + c.fila * (celda + HUECO) + 0.5}
                          width={celda - 1} height={celda - 1} role="img" aria-label={texto(c.fecha)}
                          tabIndex={c.fecha === enTabulador ? 0 : -1}
                          onFocus={() => { setParada(c.fecha); setLeida(c.fecha) }} onBlur={() => setLeida(null)}
                          onMouseEnter={() => setLeida(c.fecha)} onMouseLeave={() => setLeida(null)}>
                          <title>{texto(c.fecha)}</title>
                        </rect>
                      ))}
                    </g>
                  )
                })}
              </svg>
            )}
          </div>
        </div>
      </div>
      <p className="hb-lectura" aria-hidden="true">{leida && fechas.includes(leida) && texto(leida)}</p>
    </>
  )
}

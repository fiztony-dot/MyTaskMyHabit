import { useLayoutEffect, useRef } from 'react'
import { bloquesMeses } from '../../lib/habitos/ejes'
import { useAncho } from './useAncho'

const EJE = 16
const CABECERA = 16
const HUECO = 2
const ENTRE_MESES = 6

/**
 * Mapa de calor por meses: semanas en columnas, de lunes a domingo. Las celdas se reparten el
 * ancho o, con [maxCelda], son cuadradas de 12 px a ese tamaño. Si no caben, se desplaza y
 * empieza por lo más reciente.
 */
export default function MapaCalor({ fechas, clase, texto, titulo, maxCelda }) {
  const [ref, ancho] = useAncho()
  const scroll = useRef(null)
  const bloques = bloquesMeses(fechas)
  const columnas = bloques.reduce((t, b) => t + b.columnas, 0)
  const huecos = Math.max(bloques.length - 1, 0) * ENTRE_MESES
  const reparto = (ancho - huecos) / Math.max(columnas, 1) - HUECO
  const celda = maxCelda ? Math.min(Math.max(Math.floor(reparto), 12), maxCelda) : Math.max(reparto, 10)
  const alto = maxCelda ? celda : Math.min(Math.max(celda, 11), 22)
  const x = (b, i, col) => (b.inicio + col) * (celda + HUECO) + i * ENTRE_MESES
  const total = columnas * (celda + HUECO) + huecos
  const altura = CABECERA + 7 * (alto + HUECO)

  useLayoutEffect(() => { if (scroll.current) scroll.current.scrollLeft = scroll.current.scrollWidth }, [ancho, fechas.length])

  return (
    <div className="hb-con-eje">
      <svg width={EJE} height={altura} aria-hidden="true">
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d, i) => (
          <text key={d} className="hb-eje-texto" x="0" y={CABECERA + i * (alto + HUECO) + alto / 2 + 3}>{d}</text>
        ))}
      </svg>
      <div className="hb-mapa" ref={ref}>
        <div className="hb-scroll-x" ref={scroll}>
          {ancho > 0 && (
            <svg width={Math.floor(total)} height={altura} role="group" aria-label={titulo}>
              {bloques.map((b, i) => {
                const anchoBloque = b.columnas * (celda + HUECO)
                const ultimo = i === bloques.length - 1
                const cabe = anchoBloque >= b.texto.length * 5.5 || (ultimo && i > 0)
                return (
                  <g key={b.mes}>
                    {cabe && (
                      <text className="hb-eje-texto" y="10" x={ultimo && anchoBloque < 34 ? total : x(b, i, 0)}
                        textAnchor={ultimo && anchoBloque < 34 ? 'end' : 'start'}>{b.texto}</text>
                    )}
                    {i > 0 && <line className="hb-separa-mes" x1={x(b, i, 0) - ENTRE_MESES / 2 - HUECO / 2}
                      x2={x(b, i, 0) - ENTRE_MESES / 2 - HUECO / 2} y1={CABECERA} y2={altura} />}
                    {b.celdas.map((c) => (
                      <rect key={c.fecha} className={`hb-dia-mapa ${clase(c.fecha)}`} rx="3"
                        x={x(b, i, c.col) + 0.5} y={CABECERA + c.fila * (alto + HUECO) + 0.5}
                        width={celda - 1} height={alto - 1} role="img" aria-label={texto(c.fecha)}>
                        <title>{texto(c.fecha)}</title>
                      </rect>
                    ))}
                  </g>
                )
              })}
              <defs>
                <pattern id="hb-trama" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line className="hb-trama" x1="1" x2="1" y1="0" y2="5" />
                </pattern>
              </defs>
            </svg>
          )}
        </div>
      </div>
    </div>
  )
}

export function LeyendaMapa({ clases }) {
  return (
    <ul className="hb-leyenda">
      {clases.map(([clase, texto]) => (
        <li key={clase}>
          <svg width="14" height="14" aria-hidden="true"><rect className={`hb-dia-mapa ${clase}`} x="1" y="1" width="12" height="12" rx="3" /></svg>
          {texto}
        </li>
      ))}
    </ul>
  )
}

import { useCallback, useState } from 'react'
import { escalaAjustada, etiquetasEje, trozosLinea } from '../../lib/ejercicio/ejes'
import { etiquetasMensuales } from '../../lib/habitos/ejes'
import { numero } from '../../lib/ejercicio/formato'
import { useAncho } from '../habitos/useAncho'
import VerDatos from '../habitos/VerDatos'

const ALTO = 112
const ARRIBA = 8
const MARGEN = 4 // a los lados, para que el último punto o barra no quede al borde
const PASO_MINIMO = 4

/**
 * Una serie con eje vertical: barras desde cero o, con [linea], puntos unidos en un eje ajustado a los
 * datos. Las barras se reparten el ancho; solo hay desplazamiento si no caben. [datos]: { clave, etiqueta,
 * corta, valor, texto, marca? }; un [valor] null deja el hueco. Una sola parada de tabulador: las flechas
 * pasan de un dato a otro y el texto se lee debajo.
 */
export default function Grafica({ datos, titulo, formato = numero, linea, mensual, tabla }) {
  const [ref, ancho] = useAncho()
  const [activa, setActiva] = useState(null)
  const [parada, setParada] = useState(null)
  const alFinal = useCallback((el) => { if (el) el.scrollLeft = el.scrollWidth }, [ancho, datos.length])
  if (datos.length === 0) return <p className="hb-vacio-mini">{titulo}: sin periodos en este rango.</p>

  const valores = datos.map((d) => d.valor)
  const ajustada = linea ? escalaAjustada(valores) : null
  const min = ajustada?.min ?? 0
  const max = ajustada?.max ?? (Math.max(0, ...valores.map((v) => v ?? 0)) || 1)
  const marcas = ajustada?.marcas ?? [0, max / 2, max]
  const anchoEje = Math.max(...marcas.map((m) => formato(m).length)) * 6 + 6
  const visible = Math.max(ancho - anchoEje - 4, 0)
  const paso = Math.min(Math.max((visible - 2 * MARGEN) / datos.length, PASO_MINIMO), 48)
  const total = datos.length * paso
  const anchoSvg = Math.ceil(total + 2 * MARGEN)
  const anchoBarra = Math.max(paso * 0.7, Math.min(paso - 1, 4))
  const y = (v) => ALTO - ((v - min) / (max - min)) * (ALTO - ARRIBA)
  const x = (i) => i * paso + paso / 2
  const desde = Math.max(0, total + MARGEN - visible)
  const meses = mensual && paso >= 14 ? etiquetasMensuales(datos.map((d) => d.clave), paso) : null
  const fechas = meses ? null : etiquetasEje(datos.length, paso, desde)

  const conDato = valores.findLastIndex((v) => v != null)
  const enTabulador = Math.min(parada ?? (conDato < 0 ? datos.length - 1 : conDato), datos.length - 1)
  const teclas = (e, i) => {
    const destino = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: datos.length - 1 }[e.key]
    if (destino === undefined || destino < 0 || destino >= datos.length) return
    e.preventDefault()
    e.currentTarget.closest('svg').querySelectorAll('.hb-foco')[destino].focus()
  }

  return (
    <figure className="hb-grafico">
      <figcaption>{titulo}{linea && ' (el eje no empieza en cero)'}</figcaption>
      <div className="hb-con-eje" ref={ref}>
        <svg width={anchoEje} height={ALTO + 28} aria-hidden="true">
          {marcas.map((m) => <text key={m} className="hb-eje-texto" x={anchoEje - 4} y={y(m) + 3} textAnchor="end">{formato(m)}</text>)}
        </svg>
        <div className="hb-scroll-x" ref={alFinal}>
          {ancho > 0 && (
            <svg width={anchoSvg} height={ALTO + 28} role="group" aria-label={titulo}>
              <g transform={`translate(${MARGEN} 0)`}>
                {marcas.map((m) => <line key={m} className={m === min ? 'hb-eje' : 'hb-guia'} x1="0" x2={total} y1={y(m)} y2={y(m)} />)}
                {linea && trozosLinea(valores).map((t) => t.length > 1 && (
                  <polyline key={t[0]} className="ej-linea" points={t.map((i) => `${x(i)},${y(valores[i])}`).join(' ')} />
                ))}
                {datos.map((d, i) => {
                  const h = linea || d.valor == null ? 0 : ALTO - y(d.valor)
                  const izquierda = x(i) - anchoBarra / 2
                  const r = Math.min(4, h, anchoBarra / 2)
                  const fecha = fechas?.get(i)
                  return (
                    <g key={d.clave}>
                      {h > 0 && (
                        <path className="hb-barra"
                          d={`M${izquierda},${ALTO}V${y(d.valor) + r}q0,${-r} ${r},${-r}h${anchoBarra - 2 * r}q${r},0 ${r},${r}V${ALTO}Z`} />
                      )}
                      {linea && d.valor != null && <circle className="ej-punto-linea" cx={x(i)} cy={y(d.valor)} r={paso < 9 ? 2.5 : 4} />}
                      {d.marca && paso >= 10 && <text className="hb-eje-texto" transform={`translate(${x(i) + 3} ${ALTO - 9}) rotate(-90)`}>{d.marca}</text>}
                      <rect x={i * paso} y="0" width={paso} height={ALTO} fill="transparent" className="hb-foco" role="img"
                        aria-label={d.texto} tabIndex={i === enTabulador ? 0 : -1}
                        onFocus={() => { setActiva(d.clave); setParada(i) }} onBlur={() => setActiva(null)}
                        onMouseEnter={() => setActiva(d.clave)} onMouseLeave={() => setActiva(null)} onKeyDown={(e) => teclas(e, i)}>
                        <title>{d.texto}</title>
                      </rect>
                      {meses && (
                        <>
                          <text className="hb-eje-texto" x={x(i)} y={ALTO + 13} textAnchor="middle">{meses[i].arriba}</text>
                          <text className="hb-eje-texto" x={x(i)} y={ALTO + 25} textAnchor="middle">{meses[i].abajo}</text>
                        </>
                      )}
                      {fecha && (
                        <>
                          <text className="hb-eje-texto" {...fecha} y={ALTO + 13}>{d.corta}</text>
                          <text className="hb-eje-texto" {...fecha} y={ALTO + 25}>{d.clave.slice(0, 4)}</text>
                        </>
                      )}
                    </g>
                  )
                })}
              </g>
            </svg>
          )}
        </div>
      </div>
      <p className="hb-lectura" aria-hidden="true">{datos.find((d) => d.clave === activa)?.texto}</p>
      <VerDatos {...tabla} />
    </figure>
  )
}

import { useCallback, useState } from 'react'
import { escalaAjustada, etiquetasEje, topeBarras, trozosLinea } from '../../lib/ejercicio/ejes'
import { etiquetasMensuales } from '../../lib/habitos/ejes'
import { numero } from '../../lib/ejercicio/formato'
import { mejores, pasoBarra } from '../../lib/ejercicio/vista'
import { useAncho } from '../habitos/useAncho'
import VerDatos from '../habitos/VerDatos'

const ALTO = 112
const ARRIBA = 16 // sitio para el valor de la mejor barra
const MARGEN = 4 // a los lados, para que el último punto o barra no quede al borde

/**
 * Una serie con eje vertical: barras desde cero o, con [linea], puntos unidos en un eje ajustado a los
 * datos ([invertido]: el menor arriba). Las barras se reparten el ancho; hasta 24 no hay desplazamiento.
 * [datos]: { clave, etiqueta, corta, valor, texto, marca?, elegible?, enCurso? }; un [valor] null deja el
 * hueco. Con [marcarMejor] se destaca la barra más alta. Con [onElegir], pulsar un dato (o Intro) lo abre.
 * Una sola parada de tabulador: las flechas pasan de un dato a otro y el texto se lee debajo al pasar el
 * ratón o enfocar con el teclado.
 */
export default function Grafica({ datos, titulo, formato = numero, linea, invertido, mensual, tabla, color, marcarMejor, onElegir, nota }) {
  const [ref, ancho] = useAncho()
  const [activa, setActiva] = useState(null)
  const [parada, setParada] = useState(null)
  const alFinal = useCallback((el) => { if (el) el.scrollLeft = el.scrollWidth }, [ancho, datos.length])
  if (datos.length === 0) return <p className="hb-vacio-mini">{titulo}: sin periodos en este rango.</p>

  const valores = datos.map((d) => d.valor)
  const ajustada = linea ? escalaAjustada(valores) : null
  const min = ajustada?.min ?? 0
  const max = ajustada?.max ?? topeBarras(Math.max(0, ...valores.map((v) => v ?? 0)) || 1)
  // Con números enteros pequeños e impares no hay marca central: sería «0,5 sesiones»
  const marcas = ajustada?.marcas ?? (max <= 20 && max % 2 !== 0 && valores.every((v) => v == null || Number.isInteger(v)) ? [0, max] : [0, max / 2, max])
  const anchoEje = Math.max(...marcas.map((m) => formato(m).length)) * 6 + 6
  const visible = Math.max(ancho - anchoEje - 4, 0)
  const paso = pasoBarra(visible - 2 * MARGEN, datos.length)
  const total = datos.length * paso
  const anchoSvg = Math.ceil(total + 2 * MARGEN)
  const anchoBarra = Math.max(paso * 0.7, Math.min(paso - 1, 4))
  const alto = ALTO - ARRIBA
  const y = (v) => (invertido ? ARRIBA + ((v - min) / (max - min)) * alto : ALTO - ((v - min) / (max - min)) * alto)
  const base = invertido ? max : min
  const top = marcarMejor ? mejores(datos) : null
  const x = (i) => i * paso + paso / 2
  const desde = Math.max(0, total + MARGEN - visible)
  const meses = mensual && paso >= 14 ? etiquetasMensuales(datos.map((d) => d.clave), paso) : null
  const fechas = meses ? null : etiquetasEje(datos.length, paso, desde)

  const conDato = valores.findLastIndex((v) => v != null)
  const enTabulador = Math.min(parada ?? (conDato < 0 ? datos.length - 1 : conDato), datos.length - 1)
  const teclas = (e, i) => {
    if (onElegir && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      onElegir(datos[i])
      return
    }
    const destino = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: datos.length - 1 }[e.key]
    if (destino === undefined || destino < 0 || destino >= datos.length) return
    e.preventDefault()
    e.currentTarget.closest('svg').querySelectorAll('.hb-foco')[destino].focus()
  }

  return (
    <figure className="hb-grafico" style={color ? { '--ej-color': color } : undefined}>
      <figcaption>{titulo}{invertido && ' · menos es más rápido'}{linea && ' (el eje no empieza en cero)'}</figcaption>
      <div className="hb-con-eje" ref={ref}>
        <svg width={anchoEje} height={ALTO + 28} aria-hidden="true">
          {marcas.map((m) => <text key={m} className="hb-eje-texto" x={anchoEje - 4} y={y(m) + 3} textAnchor="end">{formato(m)}</text>)}
        </svg>
        <div className="hb-scroll-x" ref={alFinal}>
          {ancho > 0 && (
            <svg width={anchoSvg} height={ALTO + 28} role="group" aria-label={titulo} onMouseLeave={() => setActiva(null)}>
              <g transform={`translate(${MARGEN} 0)`}>
                {marcas.map((m) => <line key={m} className={m === base ? 'hb-eje' : 'hb-guia'} x1="0" x2={total} y1={y(m)} y2={y(m)} />)}
                {linea && trozosLinea(valores).map((t) => t.length > 1 && (
                  <polyline key={t[0]} className="ej-linea" points={t.map((i) => `${x(i)},${y(valores[i])}`).join(' ')} />
                ))}
                {datos.map((d, i) => {
                  const h = linea || d.valor == null ? 0 : ALTO - y(d.valor)
                  const izquierda = x(i) - anchoBarra / 2
                  const r = Math.min(4, h, anchoBarra / 2)
                  const fecha = fechas?.get(i)
                  const esMejor = top?.indices.has(i)
                  // El valor de la mejor, encima y sin salirse por los lados
                  const rotulo = top?.rotulo === i ? formato(d.valor) : null
                  const medio = rotulo ? (rotulo.length * 6) / 2 : 0
                  const lado = rotulo && (x(i) - medio < 0 ? { x: 0, textAnchor: 'start' }
                    : x(i) + medio > total ? { x: total, textAnchor: 'end' } : { x: x(i), textAnchor: 'middle' })
                  return (
                    <g key={d.clave}>
                      {h > 0 && (
                        <path className={`hb-barra ej-barra${esMejor ? ' ej-barra--mejor' : ''}`}
                          d={`M${izquierda},${ALTO}V${y(d.valor) + r}q0,${-r} ${r},${-r}h${anchoBarra - 2 * r}q${r},0 ${r},${r}V${ALTO}Z`} />
                      )}
                      {linea && d.valor != null && <circle className="ej-punto-linea" cx={x(i)} cy={y(d.valor)} r={paso < 9 ? 2.5 : 4} />}
                      {rotulo && <text className="ej-rotulo-mejor" {...lado} y={y(d.valor) - 4}>{rotulo}</text>}
                      {d.enCurso && !linea && (
                        <rect className="ej-en-curso" x={izquierda - 1.5} y={Math.min(ALTO - h, ALTO - 14) - 2}
                          width={anchoBarra + 3} height={Math.max(h, 14) + 2} rx="4" />
                      )}
                      {d.marca && paso >= 10 && <text className="hb-eje-texto" transform={`translate(${x(i) + 3} ${ALTO - 9}) rotate(-90)`}>{d.marca}</text>}
                      <rect x={i * paso} y="0" width={paso} height={ALTO} fill="transparent" className={onElegir ? 'hb-foco ej-pulsable' : 'hb-foco'}
                        role={onElegir ? 'button' : 'img'} aria-label={onElegir ? `${d.texto}. Abrir sesión` : d.texto} tabIndex={i === enTabulador ? 0 : -1}
                        onFocus={(e) => { setParada(i); if (e.target.matches(':focus-visible')) setActiva(d.clave) }} onBlur={() => setActiva(null)}
                        onMouseEnter={() => setActiva(d.clave)} onMouseLeave={() => setActiva(null)} onKeyDown={(e) => teclas(e, i)}
                        onClick={onElegir && (() => onElegir(d))}>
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
      {nota && <p className="hb-nota ej-leyenda-marca">{nota}</p>}
      <VerDatos {...tabla} />
    </figure>
  )
}

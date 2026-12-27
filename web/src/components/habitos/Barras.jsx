import { useCallback, useId, useState } from 'react'
import { etiquetasDiarias, etiquetasMensuales } from '../../lib/habitos/ejes'
import { numero } from './comun'
import { useAncho } from './useAncho'
import VerDatos from './VerDatos'

const ALTO = 112
const ARRIBA = 8

/**
 * Barras de una sola serie con eje vertical (0, mitad y máximo) y, si se pide, línea de objetivo.
 * [datos]: { clave, etiqueta, corta, valor, detalle? }. Con [mensual], [clave] es el mes;
 * con [diaria], el día, y la tabla solo se construye al desplegarla.
 * Con [navegable], cada barra se recorre con el teclado y su [texto] se lee debajo; un [valor] null
 * deja el hueco vacío. [sinTabla] para cuando la tabla va aparte y [tabla] ({cabeceras, filas}) para una propia.
 * En cada dato, [rotulo] va sobre la barra si cabe, [pausa] raya su base y [marca] se lee en vertical en el hueco.
 */
export default function Barras({ datos, objetivo, titulo, maximo, formato = numero, mensual, diaria, cabecera, color, compacta, navegable, sinTabla, tabla }) {
  const trama = useId()
  const [ref, ancho] = useAncho()
  const [activa, setActiva] = useState(null)
  const [parada, setParada] = useState(null)
  // Fija, para que leer una barra no devuelva el desplazamiento al final
  const alFinal = useCallback((el) => { if (el) el.scrollLeft = el.scrollWidth }, [ancho, datos.length])
  if (datos.length === 0) return <p className="hb-vacio-mini">{titulo}: sin periodos cerrados en este rango.</p>

  const max = maximo ?? (Math.max(objetivo ?? 0, ...datos.map((d) => d.valor)) || 1)
  const marcas = [0, max / 2, max]
  const anchoEje = Math.max(...marcas.map((m) => formato(m).length)) * 6 + 6
  const paso = Math.min(Math.max(Math.floor((ancho - anchoEje - 4) / datos.length), compacta && ancho >= 360 ? 9 : 16), 48)
  const anchoBarra = Math.max(paso - 8, Math.min(8, paso - 3))
  const total = datos.length * paso
  // Sitio para el rótulo encima de una barra casi llena
  // En horizontal si cabe en su columna; si no, en vertical, que pide más alto
  const vertical = (d) => d.rotulo.length * 4.6 > paso + 2
  const arriba = datos.some((d) => d.rotulo && vertical(d)) ? 28 : datos.some((d) => d.rotulo) ? 14 : ARRIBA
  const y = (v) => ALTO - (v / max) * (ALTO - arriba)
  const cada = Math.ceil(44 / paso)
  // Sin meses: una etiqueta cada [cada] barras, y el año debajo cuando cambia
  const conTexto = datos.map((_, i) => i).filter((i) => (datos.length - 1 - i) % cada === 0)
  const anios = new Map(conTexto.map((i, n) => {
    const anio = datos[i].clave.slice(0, 4)
    return [i, n === 0 || anio !== datos[conTexto[n - 1]].clave.slice(0, 4) ? anio : '']
  }))
  const meses = mensual ? etiquetasMensuales(datos.map((d) => d.clave), paso)
    : diaria ? etiquetasDiarias(datos.map((d) => d.clave)) : null

  // Una sola parada de tabulador por gráfica: las flechas pasan de una barra a otra
  const conDato = datos.findLastIndex((d) => d.valor != null)
  const enTabulador = Math.min(parada ?? (conDato < 0 ? datos.length - 1 : conDato), datos.length - 1)
  const teclas = (e, i) => {
    const destino = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: datos.length - 1 }[e.key]
    if (destino === undefined || destino < 0 || destino >= datos.length) return
    e.preventDefault()
    e.currentTarget.closest('svg').querySelectorAll('.hb-foco')[destino].focus()
  }

  return (
    <figure className="hb-grafico">
      <figcaption>{cabecera ?? titulo}</figcaption>
      <div className="hb-con-eje" ref={ref}>
        <svg width={anchoEje} height={ALTO + 28} aria-hidden="true">
          {marcas.map((m) => <text key={m} className="hb-eje-texto" x={anchoEje - 4} y={y(m) + 3} textAnchor="end">{formato(m)}</text>)}
        </svg>
        <div className="hb-scroll-x" ref={navegable ? alFinal : (el) => { if (el) el.scrollLeft = el.scrollWidth }}>
          <svg width={total} height={ALTO + 28} role={navegable ? 'group' : 'img'} aria-label={titulo}>
            {datos.some((d) => d.pausa) && (
              <defs>
                <pattern id={trama} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect className="hb-trama-fondo" width="4" height="4" />
                  <line className="hb-trama" x1="1" x2="1" y1="0" y2="4" />
                </pattern>
              </defs>
            )}
            {marcas.map((m) => <line key={m} className={m === 0 ? 'hb-eje' : 'hb-guia'} x1="0" x2={total} y1={y(m)} y2={y(m)} />)}
            {datos.map((d, i) => {
              const h = ALTO - y(d.valor)
              const x = i * paso + (paso - anchoBarra) / 2
              const r = Math.min(4, h, anchoBarra / 2)
              const centro = i * paso + paso / 2
              // Las fechas de los extremos se alinean hacia dentro para que no se corten
              const fecha = centro < 20 ? { x: 0, textAnchor: 'start' }
                : centro > total - 20 ? { x: total, textAnchor: 'end' } : { x: centro, textAnchor: 'middle' }
              return (
                <g key={d.clave}>
                  {/* Con navegable, un 0 % deja una marca: no es lo mismo que un mes sin dato */}
                  {navegable && d.valor === 0 && <rect className="hb-barra" style={color ? { fill: color } : undefined} x={x} y={ALTO - 2} width={anchoBarra} height="2" />}
                  {h > 0 && (
                    <path className="hb-barra" style={color ? { fill: color } : undefined}
                      d={`M${x},${ALTO}V${y(d.valor) + r}q0,${-r} ${r},${-r}h${anchoBarra - 2 * r}q${r},0 ${r},${r}V${ALTO}Z`} />
                  )}
                  {d.pausa && <rect className="hb-base-pausa" style={{ fill: `url(#${trama})` }} x={x} y={ALTO - 6} width={anchoBarra} height="6" />}
                  {d.rotulo && paso >= 10 && (() => {
                    const base = Math.min(y(d.valor), ALTO - (d.pausa ? 6 : 0)) - 3
                    return vertical(d)
                      ? <text className="hb-rotulo" transform={`translate(${centro + 3} ${base}) rotate(-90)`}>{d.rotulo}</text>
                      : <text className="hb-rotulo" x={centro} y={base} textAnchor="middle">{d.rotulo}</text>
                  })()}
                  {d.marca && paso >= 10 && <text className="hb-eje-texto" transform={`translate(${centro + 3} ${ALTO - 9}) rotate(-90)`}>{d.marca}</text>}
                  <rect x={i * paso} y="0" width={paso} height={ALTO} fill="transparent" {...(navegable && {
                    className: 'hb-foco',
                    tabIndex: i === enTabulador ? 0 : -1,
                    role: 'img',
                    'aria-label': d.texto,
                    onFocus: () => { setActiva(d.clave); setParada(i) },
                    onBlur: () => setActiva(null),
                    onMouseEnter: () => setActiva(d.clave),
                    onMouseLeave: () => setActiva(null),
                    onKeyDown: (e) => teclas(e, i),
                  })}>
                    <title>{d.texto ?? `${d.etiqueta}: ${formato(d.valor)}`}</title>
                  </rect>
                  {meses ? (
                    <>
                      <text className="hb-eje-texto" x={centro} y={ALTO + 13} textAnchor="middle">{meses[i].arriba}</text>
                      <text className="hb-eje-texto" {...(diaria ? fecha : { x: centro, textAnchor: 'middle' })} y={ALTO + 25}>{meses[i].abajo}</text>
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
            {objetivo != null && <line className="hb-objetivo" x1="0" x2={total} y1={y(objetivo)} y2={y(objetivo)} />}
          </svg>
        </div>
      </div>
      {objetivo != null && <p className="hb-nota">Línea discontinua: objetivo {formato(objetivo)}</p>}
      {navegable && <p className="hb-lectura" aria-hidden="true">{datos.find((d) => d.clave === activa)?.texto}</p>}
      {tabla ? <VerDatos {...tabla} /> : sinTabla ? null : diaria ? (
        <VerDatos cabeceras={['Día', 'Valor']} filas={[...datos].reverse().map((d) => [d.clave, d.etiqueta, formato(d.valor)])} />
      ) : (
      <details>
        <summary>Ver datos</summary>
        <table className="hb-tabla">
          <tbody>
            {[...datos].reverse().map((d) => (
              <tr key={d.clave}><th>{d.etiqueta}</th><td>{formato(d.valor)}{d.detalle ? ` · ${d.detalle}` : ''}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
      )}
    </figure>
  )
}

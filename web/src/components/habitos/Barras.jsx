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
 */
export default function Barras({ datos, objetivo, titulo, maximo, formato = numero, mensual, diaria, cabecera, color, compacta }) {
  const [ref, ancho] = useAncho()
  if (datos.length === 0) return <p className="hb-vacio-mini">{titulo}: sin periodos cerrados en este rango.</p>

  const max = maximo ?? (Math.max(objetivo ?? 0, ...datos.map((d) => d.valor)) || 1)
  const marcas = [0, max / 2, max]
  const anchoEje = Math.max(...marcas.map((m) => formato(m).length)) * 6 + 6
  const paso = Math.min(Math.max(Math.floor((ancho - anchoEje - 4) / datos.length), compacta && ancho >= 360 ? 9 : 16), 48)
  const anchoBarra = Math.max(paso - 8, Math.min(8, paso - 3))
  const total = datos.length * paso
  const y = (v) => ALTO - (v / max) * (ALTO - ARRIBA)
  const cada = Math.ceil(44 / paso)
  // Sin meses: una etiqueta cada [cada] barras, y el año debajo cuando cambia
  const conTexto = datos.map((_, i) => i).filter((i) => (datos.length - 1 - i) % cada === 0)
  const anios = new Map(conTexto.map((i, n) => {
    const anio = datos[i].clave.slice(0, 4)
    return [i, n === 0 || anio !== datos[conTexto[n - 1]].clave.slice(0, 4) ? anio : '']
  }))
  const meses = mensual ? etiquetasMensuales(datos.map((d) => d.clave), paso)
    : diaria ? etiquetasDiarias(datos.map((d) => d.clave)) : null

  return (
    <figure className="hb-grafico">
      <figcaption>{cabecera ?? titulo}</figcaption>
      <div className="hb-con-eje" ref={ref}>
        <svg width={anchoEje} height={ALTO + 28} aria-hidden="true">
          {marcas.map((m) => <text key={m} className="hb-eje-texto" x={anchoEje - 4} y={y(m) + 3} textAnchor="end">{formato(m)}</text>)}
        </svg>
        <div className="hb-scroll-x" ref={(el) => { if (el) el.scrollLeft = el.scrollWidth }}>
          <svg width={total} height={ALTO + 28} role="img" aria-label={titulo}>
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
                  {h > 0 && (
                    <path className="hb-barra" style={color ? { fill: color } : undefined}
                      d={`M${x},${ALTO}V${y(d.valor) + r}q0,${-r} ${r},${-r}h${anchoBarra - 2 * r}q${r},0 ${r},${r}V${ALTO}Z`} />
                  )}
                  <rect x={i * paso} y="0" width={paso} height={ALTO} fill="transparent">
                    <title>{`${d.etiqueta}: ${formato(d.valor)}`}</title>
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
      {diaria ? (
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

import { NOTA_BARRAS, NOTA_MAXIMO, barrasTarjeta, esMaximoMensual, mesesDeMaximo, rotulosBarras, tanto } from '../../lib/habitos/panel'
import { MiniMaximo } from './Maximo'
import { Variacion } from './Resumen'

/** Barra de cumplimiento en escala 50–100 %; sin dato, rayada (no es un 0). */
const alto = (valor) => `${Math.max(3, Math.round(Math.max(0, (Math.min(valor, 1) - 0.5) / 0.5) * 34))}px`

function Mini({ barras, rango }) {
  const diarias = rango === '30d'
  const [desde, hasta] = rotulosBarras(rango, barras)
  return (
    <>
      <span className={`hb-mini${diarias ? '' : ' hb-mini--escala'}${barras.length > 60 ? ' hb-mini--densa' : ''}`} aria-hidden="true">
        {barras.map((b) => (diarias
          ? <i key={b.clave} className={`hb-dia--${b.estado}${b.estado === 'rayado' ? ' hb-rayado' : ''}`} />
          : <i key={b.clave} className={b.valor == null ? 'hb-rayado' : undefined} style={b.valor == null ? undefined : { height: alto(b.valor) }} />))}
      </span>
      <span className="hb-mini-rotulos"><span>{desde}</span><span>{hasta}</span></span>
    </>
  )
}

export default function Lista({ rango, categorias, categoria, total, hoy, primero, onFiltro, onHabito }) {
  const visibles = categoria == null ? categorias : categorias.filter((k) => k.id === categoria)
  return (
    <>
      <div className="hb-filtros">
        <div className="hb-chips" role="group" aria-label="Filtrar por categoría">
          <button aria-pressed={categoria == null} onClick={() => onFiltro(null)}>Todas <small>{total}</small></button>
          {categorias.filter((k) => k.id != null).map((k) => (
            <button key={k.id} aria-pressed={categoria === k.id} onClick={() => onFiltro(k.id)}>{k.nombre} <small>{k.n}</small></button>
          ))}
        </div>
        <span className="hb-nota">
          {NOTA_BARRAS[rango]}
          {categorias.some((k) => k.fichas.some((f) => esMaximoMensual(f.d.habito))) && ` ${NOTA_MAXIMO}`}
        </span>
      </div>
      {visibles.map((k) => (
        <section key={k.id ?? 'sin'} style={{ '--c': k.color }} aria-label={k.nombre}>
          <div className="hb-linea-titulo">
            <i className="hb-punto" /><h2>{k.nombre}</h2>
            <span className="hb-nota">{k.n} {k.n === 1 ? 'hábito' : 'hábitos'} · {tanto(k.pct)} de cumplimiento · <Variacion puntos={k.variacion.puntos} /></span>
          </div>
          <div className="hb-rejilla">
            {k.fichas.map((f) => (
              <button key={f.id} className={`hb-caja hb-ficha${f.pausado ? ' hb-tenue' : ''}`} onClick={() => onHabito(f.id)}>
                <b className="hb-corta" title={f.nombre}>{f.nombre}</b>
                <span className="hb-ficha-v"><span>{tanto(f.pct)}</span><Variacion puntos={f.variacion.puntos} pausado={f.pausado} /></span>
                {esMaximoMensual(f.d.habito)
                  ? <MiniMaximo meses={mesesDeMaximo(f.d, rango, hoy)} unidad={f.d.habito.unidad} />
                  : <Mini barras={barrasTarjeta(f.d, rango, hoy, primero)} rango={rango} />}
                <span className="hb-corta hb-nota" title={f.objetivo}>{f.objetivo}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}

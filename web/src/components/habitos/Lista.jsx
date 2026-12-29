import {
  COMPARA, NOTA_BARRAS, alturaBarra, barrasTarjeta, escalaBarras, esMaximoMensual, mesesDeMaximo, parteObjetivo, rotulosBarras,
  tanto,
} from '../../lib/habitos/panel'
import { MiniMaximo } from './Maximo'
import { BotonCalculo } from './Calculo'
import { Variacion } from './Resumen'

const ALTO = 36

function Mini({ barras, rango, habito, nota, aviso }) {
  const diarias = rango === '30d'
  const [desde, hasta] = rotulosBarras(rango, barras)
  // En los objetivos mensuales, las barras semanales son días con actividad y no el cumplimiento:
  // van de 0 a 100 % de los días y la línea marca la parte que pide el objetivo
  const actividad = !diarias && rango !== '12m' && habito.frecuencia === 'MENSUAL'
  const escala = actividad ? { suelo: 0, techo: 1 } : escalaBarras(diarias ? [] : barras.map((b) => b.valor))
  const linea = alturaBarra(actividad ? parteObjetivo(habito) : 1, escala, ALTO)
  return (
    <>
      <span className={`hb-mini${diarias ? '' : ' hb-mini--escala'}${barras.length > 28 || (!diarias && barras.length > 16) ? ' hb-mini--densa' : ''}`} aria-hidden="true">
        <span className="hb-mini-barras">
          {barras.map((b) => {
            if (diarias) return <i key={b.clave} className={`hb-dia--${b.estado}`} />
            if (b.valor == null) return <i key={b.clave} className={b.curso ? 'hb-curso' : 'hb-vacio'} />
            const alto = alturaBarra(b.valor, escala, ALTO)
            return (
              <i key={b.clave} style={{ height: `${alto}px` }}>
                {!actividad && b.valor > 1 + 1e-9 && <b className="hb-exceso" style={{ height: `${alto - linea}px` }} />}
              </i>
            )
          })}
        </span>
        {!diarias && <span className="hb-linea" style={{ bottom: `${linea}px` }}><em>objetivo</em></span>}
      </span>
      <span className="hb-mini-rotulos"><span>{desde}</span><span>{hasta}</span></span>
      <span className="hb-ficha-barras" title={aviso ?? undefined}>{nota ?? (actividad ? 'Barras: días con actividad' : escala.excede && habito.tipo_medicion === 'PROPORCIONAL_SIN_TOPE' ? 'El exceso compensa' : '\u00a0')}</span>
    </>
  )
}

export default function Lista({ rango, categorias, categoria, total, hoy, primero, onFiltro, onHabito, onCalculo }) {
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
      </div>
      <div className="hb-guia">
        <p><b>▲▼ puntos de cumplimiento:</b> {COMPARA[rango].frase}</p>
        <p>
          {NOTA_BARRAS[rango]}
          {rango !== '30d' && <span><i className="hb-clave hb-clave--linea" />objetivo</span>}
          {rango !== '30d' && <span><i className="hb-clave hb-clave--exceso" />por encima del objetivo</span>}
          {(rango === '30d' || rango === '12m') && <span><i className="hb-clave hb-curso" />periodo en curso</span>}
          <span><i className="hb-clave hb-vacio" />en pausa o sin datos</span>
          {categorias.some((k) => k.fichas.some((f) => esMaximoMensual(f.d.habito))) && (
            <span><i className="hb-clave hb-clave--rojo" />máximo al mes: una barra por mes con lo consumido; en rojo si supera el límite</span>
          )}
        </p>
      </div>
      {visibles.map((k) => (
        <section key={k.id ?? 'sin'} style={{ '--c': k.color }} aria-label={k.nombre}>
          <div className="hb-linea-titulo">
            <i className="hb-punto" /><h2>{k.nombre}</h2>
            <span className="hb-nota">{k.n} {k.n === 1 ? 'hábito' : 'hábitos'} · {k.pct == null ? '— sin periodos cerrados en este rango' : <>{tanto(k.pct)} de cumplimiento · <Variacion puntos={k.variacion.puntos} /></>}</span>
            <BotonCalculo de={k.nombre} onClick={() => onCalculo({ tipo: 'categoria', id: k.id })} />
          </div>
          <div className="hb-rejilla">
            {k.fichas.map((f) => (
              <div key={f.id} className={`hb-caja hb-ficha${f.pausado ? ' hb-tenue' : ''}`}>
                <button type="button" className="hb-cubre" title={f.nombre} aria-label={`Abrir ${f.nombre}`} onClick={() => onHabito(f.id)} />
                <b className="hb-ficha-nombre">{f.nombre}</b>
                <span className="hb-ficha-v"><span>{tanto(f.pct)}</span><Variacion puntos={f.variacion.puntos} pausado={f.pausado} /></span>
                <span className="hb-ficha-que">{f.sinDatos ? 'sin periodos cerrados en este rango' : 'cumplimiento'} <BotonCalculo de={f.nombre} corto onClick={() => onCalculo({ tipo: 'habito', id: f.id })} /></span>
                {esMaximoMensual(f.d.habito)
                  ? <MiniMaximo meses={mesesDeMaximo(f.d, rango, hoy)} unidad={f.d.habito.unidad} nota={f.notaPausa} aviso={f.avisoPausa} />
                  : <Mini barras={barrasTarjeta(f.d, rango, hoy, primero)} rango={rango} habito={f.d.habito} nota={f.notaPausa} aviso={f.avisoPausa} />}
                <span className="hb-ficha-obj">{f.frase}</span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}

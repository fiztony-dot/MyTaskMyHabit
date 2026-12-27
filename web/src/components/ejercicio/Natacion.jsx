import { useState } from 'react'
import { natacion, ritmoMedio } from '../../lib/ejercicio/calculo'
import { diaCorto, diaLargo, distancia, duracion, numero, reloj, SIN } from '../../lib/ejercicio/formato'
import Barras from '../habitos/Barras'
import VerDatos from '../habitos/VerDatos'

const CLASES = { nado: 'Tramo nadando', parada: 'Descanso o pausa', otro: 'Otro' }
const cuenta = (n) => (n == null ? SIN : numero(n))

// Una barra por sesión; un valor ausente deja el hueco
function PorSesion({ titulo, filas, valor, formato }) {
  return (
    <Barras navegable titulo={titulo} formato={formato}
      datos={filas.map(({ s, n }, i) => ({
        clave: `${s.fecha}#${i}`,
        corta: diaCorto(s.fecha),
        etiqueta: diaLargo(s.fecha),
        valor: valor(n),
        texto: `${diaLargo(s.fecha)}: ${valor(n) == null ? SIN : formato(valor(n))}`,
        marca: valor(n) == null ? '—' : null,
      }))}
      tabla={{
        cabeceras: ['Día', titulo],
        filas: [...filas].reverse().map(({ s, n }) => [s.inicio, diaLargo(s.fecha), valor(n) == null ? SIN : formato(valor(n))]),
      }} />
  )
}

// La sesión de punta a punta: cada tramo ocupa lo que duró
function Dibujo({ s, n }) {
  if (n.segmentos.length === 0) return <p className="hb-nota">Esta sesión no trae tramos.</p>
  const fin = Math.max(s.duracionSeg ?? 0, ...n.segmentos.map((g) => g.desdeSeg + g.seg))
  const texto = (g) => `${CLASES[g.clase]}: de ${reloj(g.desdeSeg)} a ${reloj(g.desdeSeg + g.seg)} (${reloj(g.seg)})`
  return (
    <>
      <svg className="ej-tramos" width="100%" height="44" role="group" aria-label={`Tramos de la sesión del ${diaLargo(s.fecha)}`}>
        {n.segmentos.map((g) => (
          <rect key={g.desdeSeg} className={`ej-t-${g.clase} hb-foco`} x={`${(g.desdeSeg / fin) * 100}%`} width={`${(g.seg / fin) * 100}%`}
            y={g.clase === 'nado' ? 2 : 22} height={g.clase === 'nado' ? 40 : 20} tabIndex={0} role="img" aria-label={texto(g)}>
            <title>{texto(g)}</title>
          </rect>
        ))}
      </svg>
      <p className="ej-eje-tramos hb-nota"><span>0:00</span><span>{reloj(fin)}</span></p>
      <ul className="hb-claves">
        <li><span className="ej-muestra ej-muestra--nado" />Nadando (barra alta)</li>
        <li><span className="ej-muestra ej-muestra--parada" />Descanso o pausa (barra baja)</li>
      </ul>
      <VerDatos cabeceras={['Tramo', 'Desde', 'Duración']}
        filas={n.segmentos.map((g) => [g.desdeSeg, CLASES[g.clase], reloj(g.desdeSeg), reloj(g.seg)])} />
    </>
  )
}

export default function Natacion({ lista }) {
  const [elegida, setElegida] = useState(null)
  if (lista.length === 0) return null
  const filas = lista.map((s) => ({ s, n: natacion(s) }))
  const actual = filas.find((f) => f.s.inicio === elegida) ?? filas.at(-1)
  const { s, n } = actual

  return (
    <>
      <section className="hb-tarjeta">
        <h3>Natación: sesión a sesión</h3>
        <p className="hb-nota">
          Ritmo medio del rango: <strong>{reloj(ritmoMedio(lista))}</strong> por 100 m (tiempo sin pausas; solo sesiones con distancia).
        </p>
        <div className="ej-dos">
          <PorSesion titulo="Metros por sesión" filas={filas} valor={(x) => x.metros} formato={(v) => `${numero(v)} m`} />
          <PorSesion titulo="Ritmo por 100 m (menos es más rápido)" filas={filas} valor={(x) => (x.ritmo == null ? null : Math.round(x.ritmo))} formato={reloj} />
        </div>
        <div className="ej-ancha" tabIndex={0} role="region" aria-label="Detalle de las sesiones de natación">
          <VerDatos cabeceras={['Día', 'Metros', 'Ritmo /100 m', 'Activo', 'En pausa', 'Tramos', 'Descansos']}
            filas={[...filas].reverse().map(({ s: x, n: m }) => [
              x.inicio, diaLargo(x.fecha), distancia(m.metros), reloj(m.ritmo), duracion(m.activoSeg), duracion(m.pausaSeg), cuenta(m.tramos), cuenta(m.descansos),
            ])} />
        </div>
      </section>

      <section className="hb-tarjeta">
        <div className="hb-fila">
          <h3>Tramos de una sesión</h3>
          <label>
            <span className="hb-oculto">Sesión</span>
            <select className="hb-select" value={s.inicio} onChange={(e) => setElegida(e.target.value)}>
              {[...filas].reverse().map((f) => (
                <option key={f.s.inicio} value={f.s.inicio}>{diaLargo(f.s.fecha)} · {distancia(f.n.metros)}</option>
              ))}
            </select>
          </label>
        </div>
        <dl className="ej-datos">
          <div><dt>Metros</dt><dd>{distancia(n.metros)}</dd></div>
          <div><dt>Ritmo /100 m</dt><dd>{reloj(n.ritmo)}</dd></div>
          <div><dt>Tiempo activo</dt><dd>{duracion(n.activoSeg)}</dd></div>
          <div><dt>En pausa</dt><dd>{duracion(n.pausaSeg)}</dd></div>
          <div><dt>Tramos</dt><dd>{cuenta(n.tramos)}</dd></div>
          <div><dt>Descansos</dt><dd>{cuenta(n.descansos)}</dd></div>
        </dl>
        {n.activoSeg != null && s.duracionSeg > 0 && (
          <svg className="hb-barra-h" role="img" aria-label={`Activo ${duracion(n.activoSeg)}, en pausa ${duracion(n.pausaSeg)}`}>
            <rect className="ej-t-parada" width="100%" height="100%" rx="4" />
            <rect className="ej-t-nado" width={`${Math.min(n.activoSeg / s.duracionSeg, 1) * 100}%`} height="100%" rx="4" />
          </svg>
        )}
        <Dibujo s={s} n={n} />
      </section>
    </>
  )
}

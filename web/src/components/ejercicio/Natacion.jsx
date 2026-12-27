import { natacion, ritmoMedio } from '../../lib/ejercicio/calculo'
import { diaCorto, diaLargo, numero, reloj, SIN } from '../../lib/ejercicio/formato'
import Grafica from './Grafica'

// Un punto o una barra por sesión; un valor ausente deja el hueco
function PorSesion({ titulo, filas, valor, formato, onAbrir, ...grafica }) {
  const datos = filas.map(({ s, n }, i) => {
    const v = valor(n)
    return {
      clave: `${s.fecha}#${i}`, corta: diaCorto(s.fecha), sesion: s, valor: v, elegible: true,
      texto: `${diaLargo(s.fecha)}: ${v == null ? SIN : formato(v)}`,
      marca: v == null ? '—' : null,
    }
  })
  return (
    <Grafica {...grafica} titulo={titulo} formato={formato} datos={datos} onElegir={(d) => onAbrir(d.sesion)}
      nota={datos.some((d) => d.valor == null) && 'La marca vertical «—» es una sesión sin distancia registrada, no un cero.'}
      tabla={{
        cabeceras: ['Día', titulo],
        filas: [...datos].reverse().map((d) => [d.sesion.inicio, diaLargo(d.sesion.fecha), d.valor == null ? SIN : formato(d.valor)]),
      }} />
  )
}

export default function Natacion({ lista, color, onAbrir }) {
  if (lista.length === 0) return null
  const filas = lista.map((s) => ({ s, n: natacion(s) }))

  return (
    <section className="hb-tarjeta">
      <div className="hb-titulo-linea">
        <h3>Natación: sesión a sesión</h3>
        <p className="hb-nota">
          Ritmo medio del rango: <strong>{reloj(ritmoMedio(lista))}</strong> por 100 m (sin pausas; solo sesiones con distancia)
        </p>
      </div>
      <div className="ej-dos">
        <PorSesion titulo="Ritmo por 100 m" linea invertido color={color} filas={filas} onAbrir={onAbrir}
          valor={(x) => (x.ritmo == null ? null : Math.round(x.ritmo))} formato={reloj} />
        <PorSesion titulo="Metros por sesión" marcarMejor color={color} filas={filas} onAbrir={onAbrir}
          valor={(x) => x.metros} formato={(v) => `${numero(v)} m`} />
      </div>
    </section>
  )
}

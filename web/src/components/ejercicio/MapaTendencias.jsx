import { useMemo, useState } from 'react'
import { mapaCalor, NIVELES, nivel, reposoPorSemana, tendencia, tendenciaReposo, ventana } from '../../lib/ejercicio/calculo'
import { conSigno, diaCorto, diaLargo, distancia, duracion, sesiones as nSesiones, SIN } from '../../lib/ejercicio/formato'
import { RANGOS } from '../../lib/habitos/enlaces'
import { MINIMO_DIAS, UMBRAL_TENDENCIA, ventanasTendencia } from '../../lib/habitos/estadisticas'
import { LeyendaMapa } from '../habitos/MapaCalor'
import VerDatos from '../habitos/VerDatos'
import Grafica from './Grafica'
import MapaEjercicio from './MapaEjercicio'

const MEDIDAS = [['minutos', 'Minutos de ejercicio'], ['sesiones', 'Número de sesiones']]
const [a, b, c] = NIVELES.minutos
const LEYENDAS = {
  minutos: [`Menos de ${a} min`, `${a}–${b - 1} min`, `${b}–${c - 1} min`, `${c} min o más`],
  sesiones: ['1 sesión', '2 sesiones', '3 sesiones', '4 o más'],
}

const textoDelDia = (d) => {
  const fecha = `${diaLargo(d.fecha)}${d.enCurso ? ' (en curso)' : ''}`
  if (d.sinDatos) return `${fecha}: sin datos todavía`
  if (d.sesiones === 0) return `${fecha}: sin ejercicio`
  return `${fecha}: ${nSesiones(d.sesiones)}, ${d.minutos} min (${d.actividades.join(', ')})`
}

function Mapa({ sesiones, hoy, primera }) {
  const [medida, setMedida] = useState('minutos')
  const dias = useMemo(() => mapaCalor(sesiones, hoy, primera), [sesiones, hoy, primera])
  const porFecha = useMemo(() => new Map(dias.map((d) => [d.fecha, d])), [dias])
  const fechas = useMemo(() => dias.map((d) => d.fecha), [dias])
  const clase = (f) => {
    const d = porFecha.get(f)
    if (d.sinDatos) return 'hb-m-fuera'
    if (d.sesiones === 0) return d.enCurso ? 'hb-n-curso' : 'hb-n-nada'
    return `hb-n-${nivel(d[medida], medida)}`
  }
  return (
    <section className="hb-tarjeta">
      <div className="hb-fila">
        <h3>Mapa de calor de 12 meses</h3>
        <div className="hb-segmentos" role="group" aria-label="Color según">
          {MEDIDAS.map(([clave, texto]) => <button key={clave} aria-pressed={medida === clave} onClick={() => setMedida(clave)}>{texto}</button>)}
        </div>
      </div>
      <p className="hb-nota">El mapa muestra siempre los últimos 12 meses; el selector de rango no lo cambia.</p>
      <MapaEjercicio fechas={fechas} titulo="Ejercicio de cada día" clase={clase} texto={(f) => textoDelDia(porFecha.get(f))} />
      <LeyendaMapa clases={[['hb-n-nada', 'Sin ejercicio'], ...LEYENDAS[medida].map((t, i) => [`hb-n-${i + 1}`, t]),
        ['hb-n-curso', 'Hoy, en curso'], ['hb-m-fuera', 'Antes del primer dato']]} />
      <VerDatos cabeceras={['Día', 'Sesiones', 'Minutos', 'Actividades']}
        filas={[...dias].reverse().filter((d) => !d.sinDatos)
          .map((d) => [d.fecha, diaLargo(d.fecha), d.sesiones, d.minutos, d.actividades.join(', ') || SIN])} />
    </section>
  )
}

const FLECHAS = { sube: '▲ Sube', baja: '▼ Baja', igual: '= Sin cambios', sinDatos: '— Sin datos' }
const unDecimal = (n) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 })

// Para el pulso en reposo, subir no es una mejora: la flecha no lleva color de bueno o malo
function Cambio({ titulo, t, formato, neutro }) {
  return (
    <div className="hb-cifra">
      <span>{titulo}</span>
      <strong>{t.ahora == null ? SIN : formato(t.ahora)}</strong>
      <span className={neutro ? undefined : `hb-tendencia--${t.sentido}`}>
        {FLECHAS[t.sentido]}{t.pct != null && ` · ${conSigno(t.pct)} %`}
      </span>
      <small>antes: {t.antes == null ? SIN : formato(t.antes)}</small>
    </div>
  )
}

export default function MapaTendencias({ sesiones, fcReposo, hoy, primera, rango }) {
  const t = tendencia(sesiones, hoy, primera)
  const reposo = tendenciaReposo(fcReposo, hoy, primera)
  const { reciente, anterior } = ventanasTendencia(hoy)
  const { desde } = ventana(rango, hoy, primera)
  const semanas = reposoPorSemana(fcReposo, desde, hoy)

  return (
    <>
      <Mapa sesiones={sesiones} hoy={hoy} primera={primera} />
      <section className="hb-tarjeta">
        <h3>Tendencias</h3>
        <p className="hb-nota">
          Del {diaCorto(reciente[0])} al {diaCorto(reciente[1])}, frente al periodo del {diaCorto(anterior[0])} al {diaCorto(anterior[1])}, por semana.
          Cuenta como cambio a partir de un {UMBRAL_TENDENCIA} %. No depende del rango.
        </p>
        {t ? (
          <div className="hb-cifras">
            <Cambio titulo="Sesiones por semana" t={t.sesiones} formato={unDecimal} />
            <Cambio titulo="Tiempo por semana" t={t.duracionSeg} formato={duracion} />
            <Cambio titulo="Distancia por semana" t={t.distanciaM} formato={distancia} />
            {reposo && <Cambio neutro titulo="Pulso en reposo" t={reposo} formato={(v) => `${Math.round(v)} ppm`} />}
          </div>
        ) : <p className="hb-nota">Datos insuficientes: hacen falta al menos {MINIMO_DIAS} días en cada tramo.</p>}
      </section>
      {semanas.some((s) => s.bpm != null) && (
        <section className="hb-tarjeta">
          <h3>Frecuencia cardíaca en reposo</h3>
          <p className="hb-nota">
            Media de cada semana. Rango «{RANGOS.find(([k]) => k === rango)?.[1]}»: del {diaLargo(desde)} al {diaLargo(hoy)}.
            Las semanas sin dato quedan en blanco.
          </p>
          <Grafica linea titulo="Pulso en reposo por semana" formato={(v) => `${v} ppm`}
            datos={semanas.map((s) => ({
              clave: s.inicio, corta: diaCorto(s.inicio), etiqueta: `Semana del ${diaLargo(s.inicio)}`, valor: s.bpm,
              texto: `Semana del ${diaLargo(s.inicio)}${s.enCurso ? ' (en curso)' : ''}: ${s.bpm == null ? 'sin dato' : `${s.bpm} ppm (${s.dias} ${s.dias === 1 ? 'día' : 'días'})`}`,
            }))}
            tabla={{
              cabeceras: ['Semana', 'Pulso medio', 'Días con dato'],
              filas: [...semanas].reverse().map((s) => [s.inicio, `${diaLargo(s.inicio)}${s.enCurso ? ' (en curso)' : ''}`, s.bpm == null ? SIN : `${s.bpm} ppm`, s.dias]),
            }} />
        </section>
      )}
    </>
  )
}

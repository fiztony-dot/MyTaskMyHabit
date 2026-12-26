import { useState } from 'react'
import { cumplimientoTareas, evolucion } from '../../lib/habitos/calculo'
import { notaExtremos } from '../../lib/habitos/porHabito'
import { formatear, inicioMes, maxF, rango, sumarDias, sumarMeses } from '../../lib/habitos/fechas'
import Barras from './Barras'
import { CalendarioMes, Leyenda, MapaAnual } from './Graficos'
import { textoHoy, textoObjetivoCumplido, textoProgreso } from '../../lib/habitos/textos'
import { numero, racha, tanto, textoObjetivo } from './comun'

const corta = (f) => formatear(f, { day: 'numeric', month: 'numeric' })

export default function DetalleHabito({ dato, tareas, registrosTareas, desde, onVolver, onEstadisticas }) {
  const { habito, hoy, registros, versiones, pausas, periodos } = dato
  const [vista, setVista] = useState('mes')
  const [mes, setMes] = useState(inicioMes(hoy))
  const limite = habito.tipo_objetivo === 'LIMITE_MAXIMO'
  const cuantitativo = limite || habito.tipo_objetivo === 'CUANTITATIVO'
  const campo = limite ? 'valor_decimal' : 'valor_progreso'
  const primerMes = inicioMes(maxF(desde, habito.fecha_inicio))

  const diasValores = cuantitativo
    ? rango(maxF(maxF(desde, habito.fecha_inicio), sumarDias(hoy, -59)), hoy)
      .map((f) => ({ clave: f, etiqueta: formatear(f), corta: corta(f), valor: registros.get(f)?.[campo] ?? 0 }))
    : []
  const totalRango = [...registros.values()]
    .filter((r) => r.fecha >= desde && r.fecha >= habito.fecha_inicio)
    .reduce((t, r) => t + r[campo], 0)
  const objetivoDiario = cuantitativo && habito.frecuencia === 'DIARIA'
    ? (limite ? habito.limite_maximo : habito.objetivo_valor ?? habito.veces_por_dia) : null

  const barras = (por) => evolucion(periodos, por).map((g) => ({
    clave: g.inicio,
    etiqueta: por === 'semana' ? `Semana del ${formatear(g.inicio)}` : formatear(g.inicio, { month: 'long', year: 'numeric' }),
    corta: por === 'semana' ? corta(g.inicio) : formatear(g.inicio, { month: 'short' }),
    valor: Math.round(g.valor * 100),
  }))
  const porCiento = (v) => `${v} %`
  const extremos = (por) => {
    const nota = notaExtremos(barras(por).map((b) => b.clave), por, desde, hoy, habito.fecha_inicio)
    return nota && <p className="hb-nota">{nota}</p>
  }

  return (
    <div className="hb-detalle">
      <div className="hb-fila">
        <button className="hb-volver" onClick={onVolver}>
          <span className="material-icons" aria-hidden="true">arrow_back</span> Todos los hábitos
        </button>
        <button className="hb-volver" onClick={onEstadisticas}>
          <span className="material-icons" aria-hidden="true">insights</span> Ver estadísticas de este hábito
        </button>
      </div>
      <header className="hb-tarjeta">
        <h2>{habito.nombre}</h2>
        {habito.descripcion && <p className="hb-nota">{habito.descripcion}</p>}
        <p>{textoObjetivo(habito)}</p>
        <p className="hb-nota">Desde el {formatear(habito.fecha_inicio)} · {textoHoy(dato)} · {textoProgreso(dato)}{textoObjetivoCumplido(dato) && ` · ${textoObjetivoCumplido(dato)}`}</p>
        <div className="hb-cifras">
          <Cifra valor={tanto(dato.pct)} texto="cumplimiento" />
          <Cifra valor={racha(habito, dato.racha.actual)} texto="racha actual" />
          <Cifra valor={racha(habito, dato.racha.mejor)} texto="mejor racha" />
        </div>
      </header>

      <div className="hb-dos">
      <section className="hb-tarjeta">
        <div className="hb-fila">
          <h3>Calendario</h3>
          <div className="hb-segmentos" role="group" aria-label="Vista del calendario">
            <button aria-pressed={vista === 'mes'} onClick={() => setVista('mes')}>Mes</button>
            <button aria-pressed={vista === 'anual'} onClick={() => setVista('anual')}>12 meses</button>
          </div>
        </div>
        {vista === 'mes' ? (
          <>
            <div className="hb-fila hb-navegacion">
              <button aria-label="Mes anterior" disabled={mes <= primerMes} onClick={() => setMes(sumarMeses(mes, -1))}>‹</button>
              <strong>{formatear(mes, { month: 'long', year: 'numeric' })}</strong>
              <button aria-label="Mes siguiente" disabled={mes >= inicioMes(hoy)} onClick={() => setMes(sumarMeses(mes, 1))}>›</button>
            </div>
            <CalendarioMes ctx={dato} mes={mes} />
          </>
        ) : <MapaAnual ctx={dato} desde={desde} />}
        <Leyenda habito={habito} />
      </section>

      <section className="hb-tarjeta">
        <h3>Evolución</h3>
        {habito.frecuencia !== 'MENSUAL' && <Barras titulo="Cumplimiento por semana" datos={barras('semana')} formato={porCiento} maximo={100} />}
        {habito.frecuencia !== 'MENSUAL' && extremos('semana')}
        <Barras mensual titulo="Cumplimiento por mes" datos={barras('mes')} formato={porCiento} maximo={100} />
        {extremos('mes')}
      </section>
      </div>

      {cuantitativo && (
        <section className="hb-tarjeta">
          <h3>Valores</h3>
          <p>{textoProgreso(dato)}</p>
          <p className="hb-nota">Total del rango: {numero(totalRango)} {habito.unidad}</p>
          <Barras titulo={`Por día (${habito.unidad ?? 'cantidad'}), últimos 60 días como máximo`} datos={diasValores} objetivo={objetivoDiario} />
        </section>
      )}

      {tareas.length > 0 && (
        <section className="hb-tarjeta">
          <h3>Tareas</h3>
          <table className="hb-tabla">
            <tbody>
              {cumplimientoTareas(tareas, registrosTareas, maxF(desde, habito.fecha_inicio), hoy).map((t) => (
                <tr key={t.id}>
                  <th>{t.nombre}</th>
                  <td>{t.dias ? `${tanto(t.hechos / t.dias)} (${t.hechos} de ${t.dias} días registrados)` : 'Sin registros'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="hb-tarjeta">
        <h3>Versiones del objetivo</h3>
        {versiones.length === 0 ? <p className="hb-nota">Sin cambios registrados: se usan las cifras actuales.</p> : (
          <ul>{[...versiones].reverse().map((v) => <li key={v.fecha_inicio}>Desde el {formatear(v.fecha_inicio)}: {textoObjetivo(v)}</li>)}</ul>
        )}
        <h3>Pausas</h3>
        {pausas.length === 0 ? <p className="hb-nota">Nunca se ha pausado.</p> : (
          <ul>
            {[...pausas].reverse().map((p) => (
              <li key={p.id}>Del {formatear(p.fecha_inicio)} {p.fecha_fin ? `al ${formatear(sumarDias(p.fecha_fin, -1))}` : 'hasta hoy'}</li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export function Cifra({ valor, texto, detalle }) {
  return (
    <div className="hb-cifra">
      <strong>{valor}</strong>
      <span>{texto}</span>
      {detalle && <small>{detalle}</small>}
    </div>
  )
}

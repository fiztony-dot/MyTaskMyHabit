import { useCallback, useEffect, useRef, useState } from 'react'
import { borrarInforme, getInforme, getInformes, getPrevia, mensajeDe, pedirInforme } from '../../api/myfood'
import * as C from '../../lib/myfood/calc.js'
import { fechaDatos, tituloPeriodo } from '../../lib/myfood/vistas.js'
import { PERIODOS_INFORME, anotado, fechasDe, inicial, peticionDe, problemaFechas, textoBoton, textoFechas } from '../../lib/myfood/periodoInforme.js'
const TIPOS = [
  ['periodo', 'Cómo ha ido el periodo', 'Qué va bien, en qué te desvías y qué cambiar'],
  ['como', 'Cómo como', 'Patrones por días, comidas y alimentos'],
]
const CADA_MS = 3000

const fecha = (t, opciones) => new Intl.DateTimeFormat('es-ES', opciones).format(new Date(t))
const creado = (t) => fecha(t, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const dia = (d) => fecha(`${d}T12:00:00`, { weekday: 'short', day: 'numeric', month: 'short' })
const dolares = (v) => `${new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)} $`
const tituloDe = (i) => (i.tipo === 'pregunta' ? i.pregunta : TIPOS.find(([k]) => k === i.tipo)?.[1])
const mayuscula = (t) => t[0].toUpperCase() + t.slice(1)

// lo elegido sobrevive al cambio de pestaña; los informes viven en el servidor
let elegidoAntes = null
let periodoAntes = null

/** Las etiquetas de un hallazgo: cifras puestas por el servidor, con enlace a sus días o su alimento. */
function Datos({ datos, onDia, onAlimento }) {
  const [abierto, setAbierto] = useState(null)
  if (!datos.length) return null
  const d = abierto === null ? null : datos[abierto]
  return (
    <>
      <div className="mf-chips">
        {datos.map((x, i) => (x.alimento !== undefined || x.dias?.length
          ? <button key={x.etiqueta} className="mf-chip" aria-expanded={abierto === i} onClick={() => setAbierto(abierto === i ? null : i)}>{x.etiqueta}</button>
          : <span key={x.etiqueta} className="mf-chip">{x.etiqueta}</span>))}
      </div>
      {d && (
        <div className="mf-enlaces">
          {d.alimento !== undefined && <button className="mf-enlace" onClick={() => onAlimento(d.alimento, d.dias)}>Ver {d.nombre} en Alimentos</button>}
          {d.dias?.map((x) => <button key={x} className="mf-enlace" onClick={() => onDia(x)}>{dia(x)}</button>)}
        </div>
      )}
    </>
  )
}

const AVISO = 'Cifras aproximadas calculadas por MyFood. La IA puede equivocarse. No es un consejo médico.'
const PUNTOS = { proteinas: 'proteinas', hidratos: 'hidratos', grasas: 'grasas' }

/** La respuesta: titular, explicación, hallazgos y, si se piden, los cambios con su antes y después. */
function Respuesta({ informe, r, onBorrar, onOtra }) {
  const c = r.tarjeta
  return (
    <article className="tarjeta mf-informe mf-v2" aria-live="polite">
      {informe.tipo === 'pregunta'
        ? <p className="mf-preguntado">{informe.pregunta}</p>
        : <p className="mf-preguntado">{tituloDe(informe)} · {mayuscula(informe.nombre)}</p>}
      <p className="nota">{r.entendido || r.base}</p>
      {r.avisos?.map((a) => <p key={a} className="aviso-caja">{a}</p>)}
      <h2 className="mf-conclusion">{r.titular}</h2>
      {r.explicacion && <p>{r.explicacion}</p>}
      {r.hallazgos.map((h) => (
        <section key={h.titulo} className="mf-hallazgo">
          <h3>{h.titulo}</h3>
          <p>{h.texto}</p>
        </section>
      ))}
      {c && (
        <section className="mf-tarjeta-cambios">
          <h3>{c.titulo}</h3>
          <ul>
            {c.pasos.map((p) => (
              <li key={p.titulo}>
                <span className="mf-signo" aria-hidden="true">{p.signo}</span>
                <div><b>{p.titulo}</b><small>{p.detalle}</small></div>
              </li>
            ))}
          </ul>
          <table>
            <caption className="nota">{c.encabezado}</caption>
            <thead><tr><td /><th scope="col">Antes</th><th scope="col">Con los cambios</th></tr></thead>
            <tbody>
              {c.tabla.map((f) => (
                <tr key={f.id}>
                  <th scope="row"><i className={PUNTOS[f.id] ? `punto p-${f.id}` : 'punto'} />{f.nombre}</th>
                  <td>{f.antes}</td>
                  <td><b>{f.despues}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <button className="mf-boton mf-otra" onClick={onOtra}>Preguntar otra cosa</button>
      <p className="nota">{AVISO}</p>
      <button className="mf-enlace mf-borrar" onClick={() => onBorrar(informe.id)}>Borrar este informe</button>
    </article>
  )
}

function Informe({ informe, onBorrar, onDia, onAlimento, onOtra, onReintentar }) {
  const { resultado: r, estado } = informe
  if (r?.v === 2) return <Respuesta informe={informe} r={r} onBorrar={onBorrar} onOtra={onOtra} />
  return (
    <article className="tarjeta mf-informe" aria-live="polite">
      <div className="fila entre">
        <p className="nota">{tituloDe(informe)}. {mayuscula(informe.nombre)}{r?.base ? '' : `, ${informe.dias === 1 ? '1 día anotado' : `${informe.dias} días anotados`}`}. Creado el {creado(informe.creado)}</p>
        <button className="mf-enlace" onClick={() => onBorrar(informe.id)}>Borrar</button>
      </div>
      {estado === 'pendiente' && <p role="status">Analizando… Puede tardar un minuto. Puedes salir: el informe quedará en «Anteriores».</p>}
      {estado === 'error' && (
        <>
          <p className="aviso-caja" role="alert">{informe.error}</p>
          <button className="mf-boton principal" onClick={() => onReintentar(informe)}>Reintentar</button>
        </>
      )}
      {r && (
        <>
          {r.base && <p className="mf-base">{r.base}</p>}
          {r.avisos?.map((a) => <p key={a} className="aviso-caja">{a}</p>)}
          <h2 className="mf-conclusion">{r.conclusion}</h2>
          <ol className="mf-hallazgos">
            {r.hallazgos.map((h, i) => (
              <li key={h.titulo}>
                <span className="mf-numero" aria-hidden="true">{i + 1}</span>
                <div>
                  <h3>{h.titulo}</h3>
                  <p>{h.texto}</p>
                  <Datos datos={h.datos} onDia={onDia} onAlimento={onAlimento} />
                </div>
              </li>
            ))}
          </ol>
          {r.cambios.length > 0 && (
            <section className="mf-cambios">
              <h3>{r.cambios.length === 1 ? 'Un cambio' : 'Dos cambios'}</h3>
              <ol>
                {r.cambios.map((c) => <li key={c.texto}>{c.texto}<Datos datos={c.datos} onDia={onDia} onAlimento={onAlimento} /></li>)}
              </ol>
            </section>
          )}
          <p className="nota">Las cifras las calcula MyFood y la IA las interpreta. Puede equivocarse. Es orientativo, no un consejo médico.</p>
        </>
      )}
    </article>
  )
}

/** El periodo del informe: el único selector de la pestaña. */
function Periodo({ datos, eleccion, hoy, onCambio }) {
  const { periodo, ancla, desde, hasta } = eleccion
  const [a, b] = fechasDe(eleccion)
  const mal = problemaFechas(eleccion, hoy)
  fechaDatos(datos, hoy) // los títulos dependen del día en curso
  return (
    <div className="mf-periodo">
      <div className="selector" role="group" aria-label="Periodo">
        {PERIODOS_INFORME.map(([k, n]) => <button key={k} aria-pressed={k === periodo} onClick={() => onCambio({ periodo: k })}>{n}</button>)}
      </div>
      {periodo === 'libre' ? (
        <div className="mf-fechas">
          <label>Desde <input type="date" value={desde} max={hoy} onChange={(e) => onCambio({ desde: e.target.value })} /></label>
          <label>Hasta <input type="date" value={hasta} max={hoy} onChange={(e) => onCambio({ hasta: e.target.value })} /></label>
        </div>
      ) : (
        <div className="mf-mover">
          <button className="flecha" aria-label="Periodo anterior" onClick={() => onCambio({ ancla: C.moverHasta(periodo, ancla, -1, hoy) })}>‹</button>
          <b>{tituloPeriodo(periodo, ancla)}</b>
          <button className="flecha" aria-label="Periodo siguiente" disabled={b >= hoy} onClick={() => onCambio({ ancla: C.moverHasta(periodo, ancla, 1, hoy) })}>›</button>
        </div>
      )}
      {mal
        ? <p className="aviso-caja" role="alert">{mal}</p>
        : <p className="nota" role="status">{textoFechas(a, b, hoy)}. {anotado(datos, a, b, hoy).texto}.</p>}
    </div>
  )
}

export default function Informes({ datos, hoy, vista, onDia, onAlimento }) {
  const [lista, setLista] = useState(null)
  const [informe, setInforme] = useState(null)
  const [elegido, setElegido] = useState(elegidoAntes)
  const [tipo, setTipo] = useState('periodo')
  const [pregunta, setPregunta] = useState('')
  const [fallo, setFallo] = useState(null)
  const [existe, setExiste] = useState(null)
  const [previa, setPrevia] = useState(null)
  const [enviando, setEnviando] = useState(false)

  // el periodo es el mismo que en las demás pestañas; solo «Personalizado» es propio de los informes
  const [eleccion, setEleccion] = useState(() => (periodoAntes?.periodo === 'libre' ? periodoAntes
    : { ...(periodoAntes ?? inicial(hoy)), periodo: vista.periodo, ancla: vista.ancla }))
  const [a, b] = fechasDe(eleccion)
  const mal = problemaFechas(eleccion, hoy)
  const nada = !mal && !anotado(datos, a, b, hoy).hay
  const peticion = () => ({ tipo: pregunta.trim() ? 'pregunta' : tipo, ...peticionDe(eleccion), pregunta: pregunta.trim() })
  // cambiar de periodo no toca la pregunta escrita
  const cambiar = (cambios) => {
    periodoAntes = { ...eleccion, ...cambios }
    if (periodoAntes.periodo !== 'libre') Object.assign(vista, { periodo: periodoAntes.periodo, ancla: periodoAntes.ancla })
    setEleccion(periodoAntes)
    setFallo(null)
    setExiste(null)
  }

  const ver = useCallback((id) => { elegidoAntes = id; setElegido(id); setExiste(null) }, [])
  const cargarLista = useCallback(async () => {
    try {
      setLista(await getInformes())
    } catch (e) {
      setFallo(mensajeDe(e))
    }
  }, [])
  useEffect(() => { cargarLista() }, [cargarLista])

  // el elegido, o el más reciente; mientras está pendiente se vuelve a preguntar
  const id = elegido ?? lista?.informes[0]?.id ?? null
  useEffect(() => {
    if (id === null) { setInforme(null); return undefined }
    let vivo = true
    let reloj
    const pedir = async () => {
      try {
        const x = await getInforme(id)
        if (!vivo) return
        setInforme(x)
        if (x.estado === 'pendiente') reloj = setTimeout(pedir, CADA_MS)
        else cargarLista()
      } catch (e) {
        if (vivo) setFallo(mensajeDe(e))
      }
    }
    pedir()
    return () => { vivo = false; clearTimeout(reloj) }
  }, [id, cargarLista])

  const analizar = async (forzar = false, otra = null) => {
    setFallo(null)
    setExiste(null)
    setEnviando(true)
    try {
      const r = await pedirInforme({ ...(otra ?? peticion()), forzar })
      if (r.existe) setExiste(r)
      else { ver(r.id); await cargarLista() }
    } catch (e) {
      setFallo(mensajeDe(e))
    } finally {
      setEnviando(false)
    }
  }
  // el mismo informe que falló, con sus fechas y su pregunta
  const reintentar = (i) => analizar(true, { tipo: i.tipo, periodo: i.periodo, ancla: i.desde, desde: i.desde, hasta: i.hasta, pregunta: i.pregunta ?? '' })
  const escribir = useRef(null)
  const otraPregunta = () => {
    setPregunta('')
    escribir.current?.focus()
    escribir.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
  const verEnvio = async () => {
    setFallo(null)
    try {
      setPrevia(await getPrevia(peticion()))
    } catch (e) {
      setFallo(mensajeDe(e))
    }
  }
  const borrar = async (cual) => {
    if (!window.confirm('¿Borrar este informe?')) return
    try {
      await borrarInforme(cual)
      ver(null)
      setInforme(null)
      await cargarLista()
    } catch (e) {
      setFallo(mensajeDe(e))
    }
  }

  return (
    <div className="mf-contenido">
      <div className="mf-informes">
        <div className="mf-lado">
          <section className="tarjeta">
            <h2>Nuevo informe</h2>
            <Periodo datos={datos} eleccion={eleccion} hoy={hoy} onCambio={cambiar} />
            {TIPOS.map(([k, titulo, nota]) => (
              <button key={k} className="mf-tipo" aria-pressed={!pregunta.trim() && tipo === k} onClick={() => { setTipo(k); setPregunta('') }}>
                <b>{titulo}</b><small>{nota}</small>
              </button>
            ))}
            <label className="mf-pregunta">
              <b>O pregunta algo</b>
              <textarea ref={escribir} rows={2} maxLength={300} value={pregunta} placeholder="¿Por qué no llego a las proteínas?" onChange={(e) => setPregunta(e.target.value)} />
            </label>
            <button className="mf-boton principal" disabled={enviando || !!mal || nada} onClick={() => analizar()}>{enviando ? 'Pidiendo…' : pregunta.trim() ? 'Preguntar' : mal ? 'Analizar' : textoBoton(eleccion, hoy)}</button>
            {nada && <p className="nota">No anotaste nada en este periodo.</p>}
            {fallo && <p className="aviso-caja" role="alert">{fallo}</p>}
            {existe && (
              <div className="aviso-caja" role="status">
                <p>Ya tienes este informe, con los mismos datos (creado el {creado(existe.creado)}).</p>
                <div className="fila">
                  <button className="mf-boton" onClick={() => ver(existe.existe)}>Verlo</button>
                  <button className="mf-enlace" onClick={() => analizar(true)}>Pedir otro</button>
                </div>
              </div>
            )}
            <p className="nota">
              Se envía a la IA un resumen de lo que has comido, sin tu nombre, tu correo ni tu peso.{' '}
              <button className="mf-enlace" disabled={!!mal || nada} onClick={verEnvio}>Ver qué se envía</button>
            </p>
          </section>

          <section className="tarjeta">
            <h2>Anteriores</h2>
            {lista?.informes.length === 0 && <p className="nota">Todavía no has pedido ninguno.</p>}
            <ul className="mf-anteriores">
              {lista?.informes.map((i) => (
                <li key={i.id}>
                  <button aria-current={i.id === id ? 'true' : undefined} onClick={() => ver(i.id)}>
                    <b>{tituloDe(i)}</b>
                    <small>{mayuscula(i.nombre)}, creado el {creado(i.creado)}{i.estado === 'pendiente' ? ' · analizando…' : i.estado === 'error' ? ' · no se pudo hacer' : ''}</small>
                  </button>
                </li>
              ))}
            </ul>
            {lista && <p className="nota">Gasto estimado este mes: {dolares(lista.mes.coste)} ({lista.mes.pedidos} {lista.mes.pedidos === 1 ? 'pedido' : 'pedidos'}). Hoy: {lista.hoy.usados} de {lista.hoy.maximo}.</p>}
          </section>
        </div>

        {informe
          ? <Informe informe={informe} onBorrar={borrar} onDia={onDia} onAlimento={onAlimento} onOtra={otraPregunta} onReintentar={reintentar} />
          : <article className="tarjeta"><p className="nota">Elige qué quieres saber y pulsa el botón. Los informes solo se hacen cuando los pides.</p></article>}
      </div>

      {previa && (
        <div className="mf-velo" role="dialog" aria-modal="true" aria-label="Qué se envía" onKeyDown={(e) => e.key === 'Escape' && setPrevia(null)}>
          <div className="tarjeta">
            <div className="fila entre">
              <h2>Qué se envía a la IA ({previa.modelo})</h2>
              <button className="mf-boton" autoFocus onClick={() => setPrevia(null)}>Cerrar</button>
            </div>
            <h3>Instrucciones</h3>
            <pre>{previa.instrucciones}</pre>
            <h3>Datos</h3>
            <pre>{previa.mensaje}</pre>
          </div>
        </div>
      )}
    </div>
  )
}

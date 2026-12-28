import { useCallback, useEffect, useState } from 'react'
import { borrarInforme, getInforme, getInformes, getPrevia, mensajeDe, pedirInforme } from '../../api/myfood'
import * as C from '../../lib/myfood/calc.js'
import { tituloPeriodo } from '../../lib/myfood/vistas.js'

const PERIODOS = [['semana', 'Semana'], ['mes', 'Mes'], ['trimestre', '3 meses'], ['anio', 'Año']]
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
const boton = (periodo, ancla) => {
  if (periodo === 'mes') return `Analizar ${fecha(`${ancla}T12:00:00`, { month: 'long' })}`
  return { semana: 'Analizar la semana', trimestre: 'Analizar los 3 meses', anio: `Analizar ${ancla.slice(0, 4)}` }[periodo]
}

// lo elegido sobrevive al cambio de pestaña; los informes viven en el servidor
let elegidoAntes = null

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

function Informe({ informe, onBorrar, onDia, onAlimento }) {
  const { resultado: r, estado } = informe
  return (
    <article className="tarjeta mf-informe" aria-live="polite">
      <div className="fila entre">
        <p className="nota">{tituloDe(informe)}. {informe.nombre[0].toUpperCase() + informe.nombre.slice(1)}, {informe.dias} días anotados. Creado el {creado(informe.creado)}</p>
        <button className="mf-enlace" onClick={() => onBorrar(informe.id)}>Borrar</button>
      </div>
      {estado === 'pendiente' && <p role="status">Analizando… Puede tardar un minuto. Puedes salir: el informe quedará en «Anteriores».</p>}
      {estado === 'error' && <p className="aviso-caja" role="alert">{informe.error}</p>}
      {r && (
        <>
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

export default function Informes({ vista, hoy, onVista, onDia, onAlimento }) {
  const [lista, setLista] = useState(null)
  const [informe, setInforme] = useState(null)
  const [elegido, setElegido] = useState(elegidoAntes)
  const [tipo, setTipo] = useState('periodo')
  const [pregunta, setPregunta] = useState('')
  const [fallo, setFallo] = useState(null)
  const [existe, setExiste] = useState(null)
  const [previa, setPrevia] = useState(null)
  const [enviando, setEnviando] = useState(false)

  const { periodo, ancla } = vista
  const [desde, hasta] = C.rango(periodo, ancla)
  const peticion = () => ({ tipo: pregunta.trim() ? 'pregunta' : tipo, periodo, ancla, pregunta: pregunta.trim() })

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

  const analizar = async (forzar = false) => {
    setFallo(null)
    setExiste(null)
    setEnviando(true)
    try {
      const r = await pedirInforme({ ...peticion(), forzar })
      if (r.existe) setExiste(r)
      else { ver(r.id); await cargarLista() }
    } catch (e) {
      setFallo(mensajeDe(e))
    } finally {
      setEnviando(false)
    }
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
      <div className="periodo">
        <button className="flecha" aria-label="Periodo anterior" onClick={() => onVista({ ancla: C.mover(periodo, ancla, -1) })}>‹</button>
        <h2>{tituloPeriodo(periodo, ancla)}</h2>
        <button className="flecha" aria-label="Periodo siguiente" disabled={hasta >= hoy} onClick={() => onVista({ ancla: C.mover(periodo, ancla, 1) })}>›</button>
        <span className="gris">Del {dia(desde)} al {dia(hasta)}</span>
        <div className="selector" role="group" aria-label="Periodo">
          {PERIODOS.map(([k, n]) => <button key={k} aria-pressed={k === periodo} onClick={() => onVista({ periodo: k })}>{n}</button>)}
        </div>
      </div>

      <div className="mf-informes">
        <div className="mf-lado">
          <section className="tarjeta">
            <h2>Nuevo informe</h2>
            {TIPOS.map(([k, titulo, nota]) => (
              <button key={k} className="mf-tipo" aria-pressed={!pregunta.trim() && tipo === k} onClick={() => { setTipo(k); setPregunta('') }}>
                <b>{titulo}</b><small>{nota}</small>
              </button>
            ))}
            <label className="mf-pregunta">
              <b>O pregunta algo</b>
              <textarea rows={2} maxLength={300} value={pregunta} placeholder="¿Por qué no llego a las proteínas?" onChange={(e) => setPregunta(e.target.value)} />
            </label>
            <button className="mf-boton principal" disabled={enviando} onClick={() => analizar()}>{enviando ? 'Pidiendo…' : boton(periodo, ancla)}</button>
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
              <button className="mf-enlace" onClick={verEnvio}>Ver qué se envía</button>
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
                    <small>{i.nombre[0].toUpperCase() + i.nombre.slice(1)}, creado el {creado(i.creado)}{i.estado === 'pendiente' ? ' · analizando…' : i.estado === 'error' ? ' · no se pudo hacer' : ''}</small>
                  </button>
                </li>
              ))}
            </ul>
            {lista && <p className="nota">Gasto estimado este mes: {dolares(lista.mes.coste)} ({lista.mes.pedidos} {lista.mes.pedidos === 1 ? 'pedido' : 'pedidos'}). Hoy: {lista.hoy.usados} de {lista.hoy.maximo}.</p>}
          </section>
        </div>

        {informe
          ? <Informe informe={informe} onBorrar={borrar} onDia={onDia} onAlimento={onAlimento} />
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

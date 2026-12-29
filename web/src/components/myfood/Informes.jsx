import { useCallback, useEffect, useRef, useState } from 'react'
import { borrarInforme, getInforme, getInformes, getPrevia, mensajeDe, pedirInforme } from '../../api/myfood'
import * as C from '../../lib/myfood/calc.js'
import { fechaDatos, tituloPeriodo } from '../../lib/myfood/vistas.js'
import { PERIODOS_INFORME, anotado, fechasDe, inicial, peticionDe, problemaFechas, textoFechas } from '../../lib/myfood/periodoInforme.js'
const TIPOS = [
  ['periodo', 'Cómo ha ido el periodo', 'Qué va bien, en qué te desvías y qué cambiar'],
  ['como', 'Cómo como', 'Patrones por días, comidas y alimentos'],
]
const EJEMPLOS = ['¿Por qué no llego a las proteínas?', '¿Qué ceno hoy?', '¿Qué día comí peor?']
const CADA_MS = 3000

const fecha = (t, opciones) => new Intl.DateTimeFormat('es-ES', opciones).format(new Date(t))
const creado = (t) => fecha(t, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const dia = (d) => fecha(`${d}T12:00:00`, { weekday: 'short', day: 'numeric', month: 'short' })
const dolares = (v) => `${new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)} $`
const tituloDe = (i) => (i.tipo === 'pregunta' ? i.pregunta : TIPOS.find(([k]) => k === i.tipo)?.[1])
const mayuscula = (t) => t[0].toUpperCase() + t.slice(1)

// el periodo sobrevive al cambio de pestaña; la respuesta abierta, no: nunca se abre sola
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
function Respuesta({ informe, r, onBorrar }) {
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
      <p className="nota">{AVISO}</p>
      <button className="mf-enlace mf-borrar" onClick={() => onBorrar(informe.id)}>Borrar este informe</button>
    </article>
  )
}

function Informe({ informe, onBorrar, onDia, onAlimento, onReintentar }) {
  const { resultado: r, estado } = informe
  if (r?.v === 2) return <Respuesta informe={informe} r={r} onBorrar={onBorrar} />
  return (
    <article className="tarjeta mf-informe" aria-live="polite">
      <div className="fila entre">
        <p className="nota">{informe.tipo === 'pregunta' ? '' : `${tituloDe(informe)}. `}{mayuscula(informe.nombre)}{r?.base ? '' : `, ${informe.dias === 1 ? '1 día anotado' : `${informe.dias} días anotados`}`}. Creado el {creado(informe.creado)}</p>
        <button className="mf-enlace" onClick={() => onBorrar(informe.id)}>Borrar</button>
      </div>
      {informe.tipo === 'pregunta' && <p className="mf-preguntado">{informe.pregunta}</p>}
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
  const mes = mayuscula(C.fecha(ancla).toLocaleDateString('es-ES', { timeZone: 'UTC', month: 'long' }))
  const movible = periodo !== 'libre'
  return (
    <div className="mf-periodo">
      <div className="mf-fichas" role="group" aria-label="Periodo">
        {PERIODOS_INFORME.map(([k, n]) => <button key={k} className="mf-ficha" aria-pressed={k === periodo} onClick={() => onCambio({ periodo: k })}>{k === 'mes' ? mes : n}</button>)}
      </div>
      {!movible && (
        <div className="mf-fechas">
          <label>Desde <input type="date" value={desde} max={hoy} onChange={(e) => onCambio({ desde: e.target.value })} /></label>
          <label>Hasta <input type="date" value={hasta} max={hoy} onChange={(e) => onCambio({ hasta: e.target.value })} /></label>
        </div>
      )}
      {mal
        ? <p className="aviso-caja" role="alert">{mal}</p>
        : (
          <div className="mf-mover">
            {movible && <button className="flecha" aria-label="Periodo anterior" onClick={() => onCambio({ ancla: C.moverHasta(periodo, ancla, -1, hoy) })}>‹</button>}
            <p className="nota" role="status">{textoFechas(a, b, hoy)}. {anotado(datos, a, b, hoy).texto}</p>
            {movible && <button className="flecha" aria-label="Periodo siguiente" disabled={b >= hoy} onClick={() => onCambio({ ancla: C.moverHasta(periodo, ancla, 1, hoy) })}>›</button>}
          </div>
        )}
    </div>
  )
}

export default function Informes({ datos, hoy, vista, onDia, onAlimento }) {
  const [lista, setLista] = useState(null)
  const [informe, setInforme] = useState(null)
  const [id, setId] = useState(null) // ninguno abierto al entrar
  const [pregunta, setPregunta] = useState('')
  const [otra, setOtra] = useState('')
  const [fallo, setFallo] = useState(null)
  const [existe, setExiste] = useState(null)
  const [previa, setPrevia] = useState(null)
  const [enviando, setEnviando] = useState(null) // lo que se está pidiendo

  // el periodo es el mismo que en las demás pestañas; solo «Fechas» es propio de los informes
  const [eleccion, setEleccion] = useState(() => (periodoAntes?.periodo === 'libre' ? periodoAntes
    : { ...(periodoAntes ?? inicial(hoy)), periodo: vista.periodo, ancla: vista.ancla }))
  const [a, b] = fechasDe(eleccion)
  const mal = problemaFechas(eleccion, hoy)
  const nada = !mal && !anotado(datos, a, b, hoy).hay
  const noSePuede = !!enviando || !!mal || nada
  const peticion = (tipo, texto = '') => ({ tipo, ...peticionDe(eleccion), pregunta: texto.trim() })
  // cambiar de periodo no toca la pregunta escrita
  const cambiar = (cambios) => {
    periodoAntes = { ...eleccion, ...cambios }
    if (periodoAntes.periodo !== 'libre') Object.assign(vista, { periodo: periodoAntes.periodo, ancla: periodoAntes.ancla })
    setEleccion(periodoAntes)
    setFallo(null)
    setExiste(null)
  }

  const ver = useCallback((cual) => {
    setId(cual)
    setInforme(null)
    setOtra('')
    setFallo(null)
    setExiste(null)
  }, [])
  const cargarLista = useCallback(async () => {
    try {
      setLista(await getInformes())
    } catch (e) {
      setFallo(mensajeDe(e))
    }
  }, [])
  useEffect(() => { cargarLista() }, [cargarLista])
  // mientras haya alguno analizándose, la lista se vuelve a leer
  useEffect(() => {
    if (!lista?.informes.some((i) => i.estado === 'pendiente')) return undefined
    const reloj = setTimeout(cargarLista, CADA_MS)
    return () => clearTimeout(reloj)
  }, [lista, cargarLista])

  // el abierto; mientras está pendiente se vuelve a preguntar
  useEffect(() => {
    if (id === null) return undefined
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

  const analizar = async (cuerpoPeticion, forzar = false) => {
    setFallo(null)
    setExiste(null)
    setEnviando(cuerpoPeticion)
    try {
      const r = await pedirInforme({ ...cuerpoPeticion, forzar })
      if (r.existe) setExiste({ ...r, cuerpo: cuerpoPeticion })
      else { setPregunta(''); ver(r.id); await cargarLista() }
    } catch (e) {
      setFallo(mensajeDe(e))
    } finally {
      setEnviando(null)
    }
  }
  // con las mismas fechas que el informe abierto
  const delInforme = (i, tipo, texto) => ({ tipo, periodo: i.periodo, ancla: i.desde, desde: i.desde, hasta: i.hasta, pregunta: texto })
  const reintentar = (i) => analizar(delInforme(i, i.tipo, i.pregunta ?? ''), true)
  // cada pregunta va sola: no se envía la respuesta que se está viendo
  const seguir = (e) => {
    e.preventDefault()
    if (otra.trim() && !enviando) analizar(delInforme(informe, 'pregunta', otra.trim()))
  }
  const escribir = useRef(null)
  const nueva = () => {
    ver(null)
    setPregunta('')
    requestAnimationFrame(() => escribir.current?.focus())
  }
  const verEnvio = async (cuerpoPeticion) => {
    setFallo(null)
    try {
      setPrevia(await getPrevia(cuerpoPeticion))
    } catch (e) {
      setFallo(mensajeDe(e))
    }
  }
  const borrar = async (cual) => {
    if (!window.confirm('¿Borrar este informe?')) return
    try {
      await borrarInforme(cual)
      ver(null)
      await cargarLista()
    } catch (e) {
      setFallo(mensajeDe(e))
    }
  }

  const avisos = (
    <>
      {fallo && <p className="aviso-caja" role="alert">{fallo}</p>}
      {existe && (
        <div className="aviso-caja" role="status">
          <p>Ya tienes este informe, con los mismos datos (creado el {creado(existe.creado)}).</p>
          <div className="fila">
            <button className="mf-boton" onClick={() => ver(existe.existe)}>Verlo</button>
            <button className="mf-enlace" onClick={() => analizar(existe.cuerpo, true)}>Pedir otro</button>
          </div>
        </div>
      )}
    </>
  )
  const envio = (cuerpoPeticion, desactivado) => (
    <p className="nota">
      Se envía un resumen de lo que has comido, sin tu nombre, tu correo ni tu peso.{' '}
      <button className="mf-enlace" disabled={desactivado} onClick={() => verEnvio(cuerpoPeticion)}>Ver qué se envía</button>
    </p>
  )

  let principal
  if (enviando) {
    principal = (
      <div className="mf-principal" aria-live="polite">
        <p className="mf-preguntado">{enviando.tipo === 'pregunta' ? enviando.pregunta : tituloDe(enviando)}</p>
        <p role="status">Analizando… Puede tardar un minuto. Puedes salir: quedará en «Anteriores».</p>
      </div>
    )
  } else if (id !== null) {
    principal = (
      <div className="mf-principal">
        {informe
          ? <Informe informe={informe} onBorrar={borrar} onDia={onDia} onAlimento={onAlimento} onReintentar={reintentar} />
          : <p className="nota" role="status">Abriendo…</p>}
        {avisos}
        {informe && informe.estado !== 'pendiente' && (
          <>
            <form className="mf-seguir" onSubmit={seguir}>
              <input aria-label="Pregunta otra cosa" maxLength={300} value={otra} placeholder="Pregunta otra cosa…" onChange={(e) => setOtra(e.target.value)} />
              <button className="mf-boton principal" disabled={!otra.trim()}>Preguntar</button>
            </form>
            {envio(delInforme(informe, 'pregunta', otra.trim() || informe.pregunta || EJEMPLOS[0]), false)}
          </>
        )}
      </div>
    )
  } else {
    principal = (
      <div className="mf-principal">
        <h2 className="mf-saber">¿Qué quieres saber?</h2>
        <Periodo datos={datos} eleccion={eleccion} hoy={hoy} onCambio={cambiar} />
        <form className="mf-caja" onSubmit={(e) => { e.preventDefault(); if (pregunta.trim() && !noSePuede) analizar(peticion('pregunta', pregunta)) }}>
          <textarea
            ref={escribir} autoFocus rows={4} maxLength={300} aria-label="Tu pregunta" value={pregunta} placeholder="Escribe tu pregunta…"
            onChange={(e) => setPregunta(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.form.requestSubmit() }}
          />
          <button className="mf-boton principal" disabled={!pregunta.trim() || noSePuede}>Preguntar</button>
        </form>
        {nada && <p className="nota">No anotaste nada en este periodo.</p>}
        {avisos}
        <h3>O prueba con una de estas</h3>
        <div className="mf-fichas">
          {EJEMPLOS.map((x) => <button key={x} className="mf-ficha" onClick={() => { setPregunta(x); escribir.current?.focus() }}>{x}</button>)}
        </div>
        <h3>Informes preparados</h3>
        <div className="mf-preparados">
          {TIPOS.map(([k, titulo, nota]) => (
            <button key={k} className="mf-tipo" disabled={noSePuede} onClick={() => analizar(peticion(k))}>
              <b>{titulo}</b><small>{nota}</small>
            </button>
          ))}
        </div>
        {envio(peticion(pregunta.trim() ? 'pregunta' : 'periodo', pregunta), !!mal || nada)}
      </div>
    )
  }

  return (
    <div className="mf-contenido">
      <div className="mf-informes">
        <button className={id === null && !enviando ? 'mf-nueva' : 'mf-nueva destacada'} onClick={nueva}>+ Nueva pregunta</button>
        {principal}
        <div className="mf-historial">
          <h2>Anteriores</h2>
          {lista?.informes.length === 0 && <p className="nota">Todavía no has pedido ninguno.</p>}
          <ul className="mf-anteriores">
            {lista?.informes.map((i) => (
              <li key={i.id}>
                <button aria-current={i.id === id ? 'true' : undefined} onClick={() => ver(i.id)}>
                  <b>{tituloDe(i)}</b>
                  <small>{i.tipo === 'pregunta' ? 'Pregunta. ' : ''}{mayuscula(i.nombre)}{i.estado === 'pendiente' ? ' · analizando…' : i.estado === 'error' ? ' · no se pudo hacer' : ''}</small>
                </button>
              </li>
            ))}
          </ul>
          {lista && <p className="nota mf-gasto">Gasto estimado este mes: {dolares(lista.mes.coste)} ({lista.mes.pedidos} {lista.mes.pedidos === 1 ? 'pedido' : 'pedidos'}). Hoy: {lista.hoy.usados} de {lista.hoy.maximo}.</p>}
        </div>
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

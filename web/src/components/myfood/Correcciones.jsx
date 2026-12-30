import { useState } from 'react'
import { cancelarCorreccion, corregir, deshacerCorreccion, mensajeDe } from '../../api/myfood'
import * as C from '../../lib/myfood/calc.js'

const NUTRIENTES = { kcal: 'Calorías (kcal)', grasas: 'Grasas (g)', saturadas: 'Saturadas (g)', hidratos: 'Hidratos (g)', azucares: 'Azúcares (g)', fibra: 'Fibra (g)', proteinas: 'Proteínas (g)', sal: 'Sal (g)' }
const NOMBRES = { nombre: 'nombre', marca: 'marca', porMl: 'g o ml', racion: 'ración', grupo: 'grupo', nova: 'ultraprocesado', completar: 'datos propuestos', kcal: 'calorías', grasas: 'grasas', saturadas: 'saturadas', hidratos: 'hidratos', azucares: 'azúcares', fibra: 'fibra', proteinas: 'proteínas', sal: 'sal' }

const escrito = (v) => (v === null || v === undefined ? '' : String(Math.round(v * 1000) / 1000).replace('.', ','))
/** Coma o punto. `null` si está vacío; `undefined` si no es un número. */
export const numero = (t) => {
  const s = t.trim().replace(',', '.')
  if (!s) return null
  return /^(\d+(\.\d*)?|\.\d+)$/.test(s) ? Number(s) : undefined
}
const procesado = (nova) => (nova === null || nova === undefined ? '' : nova === 4 ? 'si' : 'no')

const inicial = (f) => ({
  nombre: f.nombre, marca: f.marca ?? '', porMl: f.porMl, racion: escrito(f.racion), grupo: f.grupo ?? '', nova: procesado(f.nova),
  ...Object.fromEntries(C.CAMPOS.map((k, i) => [k, escrito(f.n[i])])),
})

/** Lo que cambia respecto a la ficha y qué campos no son números. */
export function cambiosDe(f, x) {
  const antes = inicial(f)
  const cambios = {}
  const mal = []
  for (const k of Object.keys(antes)) {
    if (x[k] === antes[k]) continue
    if (k === 'nombre') cambios[k] = x[k].trim()
    else if (k === 'marca') cambios[k] = x[k].trim() || null
    else if (k === 'porMl') cambios[k] = x[k]
    else if (k === 'grupo') cambios[k] = x[k] || null
    else if (k === 'nova') cambios[k] = x[k] === '' ? null : x[k] === 'si' ? 4 : 1
    else {
      const v = numero(x[k])
      if (v === undefined) mal.push(k)
      else cambios[k] = v
    }
  }
  return { cambios, mal }
}

export function Editar({ ficha, pendiente, onCerrar, onGuardado }) {
  const [x, setX] = useState(() => inicial(ficha))
  const [anotado, setAnotado] = useState(true)
  const [fallo, setFallo] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const poner = (k) => (e) => setX({ ...x, [k]: e.target.value })
  const { cambios, mal } = cambiosDe(ficha, x)
  const unidad = x.porMl ? 'ml' : 'g'
  // cómo quedaría la ficha, con las mismas reglas que la app
  const queda = Object.fromEntries(C.CAMPOS.map((k) => [k, numero(x[k]) ?? null]))
  const problemas = C.revisar(queda, x.nombre, x.grupo || null, x.porMl)
  const imposibles = problemas.filter((p) => p.imposible)
  const tocaValores = C.CAMPOS.some((k) => k in cambios)
  const listo = Object.keys(cambios).length > 0 && !mal.length && x.nombre.trim() && !guardando && !(tocaValores && imposibles.length)

  const guardar = async (e) => {
    e.preventDefault()
    if (!listo) return
    setGuardando(true)
    setFallo(null)
    try {
      await corregir({ ficha: ficha.ref, cambios, apuntes: ficha.apuntes > 0 && anotado })
      await onGuardado()
      onCerrar()
    } catch (err) {
      setFallo(mensajeDe(err))
      setGuardando(false)
    }
  }
  const campo = (k, etiqueta, extra = {}) => (
    <label key={k}>{etiqueta}<input value={x[k]} onChange={poner(k)} aria-invalid={mal.includes(k) || problemas.some((p) => p.campo === k) || undefined} {...extra} /></label>
  )

  return (
    <div className="mf-velo" role="dialog" aria-modal="true" aria-label={`Editar ${ficha.nombre}`} onKeyDown={(e) => e.key === 'Escape' && onCerrar()}>
      <form className="tarjeta mf-ficha-editar" onSubmit={guardar}>
        <h2>Editar alimento</h2>
        {pendiente && <p className="mf-pendiente">Pendiente de llegar al móvil</p>}
        {campo('nombre', 'Nombre', { maxLength: 120, autoFocus: true })}
        {campo('marca', 'Marca', { maxLength: 60 })}
        <label>Valores por
          <select value={x.porMl ? 'ml' : 'g'} onChange={(e) => setX({ ...x, porMl: e.target.value === 'ml' })}>
            <option value="g">100 g</option><option value="ml">100 ml</option>
          </select>
        </label>
        <div className="mf-valores">
          {C.CAMPOS.map((k) => campo(k, NUTRIENTES[k], { inputMode: 'decimal' }))}
          {campo('racion', `Ración (${unidad})`, { inputMode: 'decimal' })}
        </div>
        <label>Grupo de la pirámide
          <select value={x.grupo} onChange={poner('grupo')}>
            <option value="">Sin clasificar</option>
            {C.GRUPOS.map(([codigo, nombre]) => <option key={codigo} value={codigo}>{nombre}</option>)}
          </select>
        </label>
        <label>Ultraprocesado
          <select value={x.nova} onChange={poner('nova')}>
            <option value="">Sin saber</option><option value="si">Sí</option><option value="no">No</option>
          </select>
        </label>
        {mal.length > 0 && <p className="aviso-caja" role="alert">Escribe solo números, con coma o punto: {mal.map((k) => NOMBRES[k]).join(', ')}.</p>}
        {problemas.length > 0 && (
          <ul className="aviso-caja mf-problemas" role="alert">
            {problemas.map((p) => (
              <li key={p.texto}>
                {p.texto}
                {p.probable !== null && (
                  <button type="button" className="mf-enlace" onClick={() => setX({ ...x, [p.campo]: escrito(p.probable) })}>
                    Poner {escrito(p.probable)} en {NOMBRES[p.campo]}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {ficha.apuntes > 0 && (
          <label className="mf-casilla">
            <input type="checkbox" checked={anotado} onChange={(e) => setAnotado(e.target.checked)} />
            Corregir también lo ya anotado ({ficha.apuntes === 1 ? '1 apunte' : `${ficha.apuntes} apuntes`})
          </label>
        )}
        <p className="nota">El grupo y el ultraprocesado valen para todo. El cambio llega al móvil cuando abras MyFood.</p>
        {fallo && <p className="aviso-caja" role="alert">{fallo}</p>}
        {Object.keys(ficha.c?.origen ?? {}).length > 0 && (
          <details>
            <summary>De dónde sale cada valor</summary>
            {Object.entries(ficha.c.origen).map(([k, de]) => <p key={k} className="nota">{ORIGEN[k] ?? k}: {de}</p>)}
          </details>
        )}
        <div className="fila">
          <button className="mf-boton principal" disabled={!listo}>Guardar</button>
          <button type="button" className="mf-boton" onClick={onCerrar}>Cancelar</button>
        </div>
      </form>
    </div>
  )
}

const dicho = (k, v) => (v === null || v === undefined ? 'sin dato' : k === 'porMl' ? (v ? 'ml' : 'g')
  : k === 'nova' ? (v === null || v === undefined ? 'sin saber' : v === 4 ? 'sí' : 'no') : k === 'grupo' ? (C.GRUPOS.find(([c]) => c === v)?.[1] ?? v) : typeof v === 'number' ? escrito(v) : v)
const ORIGEN = { ...NOMBRES, ala: 'ALA (omega 3 vegetal)', epa: 'EPA', dha: 'DHA', nova: 'procesado' }
const resumen = (c) => c.cambios.completar ? (c.cambios.completar === 'aceptar' ? 'datos propuestos aceptados' : 'marcado como «No lo sé»') : Object.keys(c.cambios).map((k) => `${NOMBRES[k]} ${dicho(k, c.antes[k])} → ${dicho(k, c.cambios[k])}`).join(', ')

/**
 * Lo enviado al móvil: en cualquier pestaña, una línea si algo está pendiente; en Alimentos, el enlace a las
 * correcciones recientes, con la lista y la opción de deshacer.
 */
export function Pendientes({ lista, onCambio, conLista }) {
  const [fallo, setFallo] = useState(null)
  const [abierta, setAbierta] = useState(false)
  const hacer = async (accion, id) => {
    setFallo(null)
    try {
      await accion(id)
    } catch (e) {
      setFallo(mensajeDe(e))
    }
    await onCambio()
  }
  const pendientes = lista.filter((c) => c.estado === 'pendiente')
  const hechas = lista.filter((c) => (c.estado === 'aplicada' || c.estado === 'rechazada') && !c.deshecha)
  if (!pendientes.length && !hechas.length) return null
  const conAviso = hechas.filter((c) => c.aviso).length
  const fila = (c, texto, boton) => (
    <li key={c.id}>
      <span><b>{c.nombre}</b>: {resumen(c)}. <span className={c.aviso ? 'mf-pendiente' : 'gris'}>{texto}</span></span>
      {boton}
    </li>
  )
  return (
    <>
      {pendientes.length > 0 && (
        <button className="mf-aviso-linea" role="status" onClick={() => setAbierta(true)}>
          {pendientes.length === 1 ? '1 corrección pendiente' : `${pendientes.length} correcciones pendientes`} de llegar al móvil
        </button>
      )}
      {conLista && (
        <button className="mf-enlace mf-enlace-correcciones" onClick={() => setAbierta(true)}>
          Correcciones recientes{conAviso ? ` (${conAviso} con aviso)` : ''}
        </button>
      )}
      {abierta && (
        <div className="mf-velo" role="dialog" aria-modal="true" aria-label="Correcciones recientes" onKeyDown={(e) => e.key === 'Escape' && setAbierta(false)}>
          <section className="tarjeta mf-correcciones">
            <h2>Correcciones recientes</h2>
            {fallo && <p className="aviso-caja" role="alert">{fallo}</p>}
            <ul>
              {pendientes.map((c) => fila(c, 'Pendiente de llegar al móvil.', <button className="mf-enlace" onClick={() => hacer(cancelarCorreccion, c.id)}>Cancelar</button>))}
              {hechas.map((c) => fila(c, c.aviso ?? 'Aplicada en el móvil.',
                c.estado === 'aplicada' ? <button className="mf-enlace" onClick={() => hacer(deshacerCorreccion, c.id)}>Deshacer</button> : null))}
            </ul>
            <div><button className="mf-boton" autoFocus onClick={() => setAbierta(false)}>Cerrar</button></div>
          </section>
        </div>
      )}
    </>
  )
}

import { useEffect, useRef, useState } from 'react'
import { pegarNatacion } from '../../api/ejercicio'
import { diaLargo, duracion, mayuscula } from '../../lib/ejercicio/formato'

// La ventana no interpreta el texto ni calcula: enseña lo que devuelve el Worker y guarda al confirmar.

const hora = (s) => new Date(Date.parse(s.inicio) + (s.desfaseSeg ?? 0) * 1000).toISOString().slice(11, 16)

const mensajeDe = (e) => (
  [404, 405].includes(e.response?.status)
    ? 'El servidor todavía no admite pegar sesiones: falta desplegar el Worker.'
    : e.response?.data?.error ?? 'No se ha podido conectar. No se ha guardado nada.'
)

export default function PegarNatacion({ onCerrar, onGuardado, onVer }) {
  const dialogo = useRef(null)
  const [texto, setTexto] = useState('')
  const [vista, setVista] = useState(null)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => { dialogo.current.showModal() }, [])

  const enviar = async (guardar) => {
    setOcupado(true)
    setError('')
    try {
      const r = await pegarNatacion(texto, guardar)
      // Una respuesta que no cumple el contrato (p. ej. el HTML de la web) no es una vista previa
      if (!Array.isArray(r?.campos)) throw new Error('Respuesta no válida')
      setVista(r)
      if (r.guardado) onGuardado()
    } catch (e) {
      setError(mensajeDe(e))
    } finally {
      setOcupado(false)
    }
  }

  const s = vista?.sesion

  return (
    <dialog ref={dialogo} className="ej-ventana" aria-labelledby="ej-pegar" onClose={onCerrar}>
      <h2 id="ej-pegar">Pegar sesión de natación</h2>

      {!vista?.guardado && (
        <textarea
          aria-label="Texto de la sesión" rows={10} value={texto} disabled={ocupado}
          placeholder={'Sesión: 40\nFecha: 05/01/2027\nVueltas: 40\n…'}
          onChange={(e) => { setTexto(e.target.value); setVista(null); setError('') }}
        />
      )}

      {error && <p className="ej-fallo" role="alert">{error}</p>}

      {vista && (
        <div aria-live="polite">
          <h3>{vista.guardado ? 'Guardado' : 'Vista previa'}{vista.numero != null && ` · sesión #${vista.numero}`}</h3>
          {vista.errores.map((e) => <p key={e} className="ej-fallo">{e}</p>)}
          {s && (
            <p>
              Natación del reloj: {mayuscula(diaLargo(vista.fecha))}, {hora(s)} · {duracion(s.activoSeg ?? s.duracionSeg)}
              {s.distanciaM > 0 && ` · ${Math.round(s.distanciaM)} m`}
            </p>
          )}
          {vista.avisos.map((a) => <p key={a} className="ej-aviso">{a}</p>)}
          {vista.campos.length > 0 && (
            <table>
              <thead><tr><th>Campo</th><th>Valor</th>{vista.existe && <th>Antes</th>}</tr></thead>
              <tbody>
                {vista.campos.map((c) => (
                  <tr key={c.nombre} className={c.cambia ? 'ej-cambia' : undefined}>
                    <th scope="row">{c.nombre}</th>
                    <td>{c.valor ?? '—'}</td>
                    {vista.existe && <td>{c.antes ?? '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {vista.noEntendidos.length > 0 && (
            <div className="ej-fallo">
              <p>Esto no se ha entendido y no se guardará:</p>
              <ul>{vista.noEntendidos.map((l, i) => <li key={i}>{l}</li>)}</ul>
            </div>
          )}
        </div>
      )}

      <div className="ej-saltos">
        {!vista && (
          <button className="ej-boton ej-pulsable" disabled={ocupado || !texto.trim()} onClick={() => enviar(false)}>
            {ocupado ? 'Un momento…' : 'Ver vista previa'}
          </button>
        )}
        {vista && !vista.guardado && (
          <button className="ej-boton ej-pulsable" disabled={ocupado || vista.errores.length > 0} onClick={() => enviar(true)}>
            {ocupado ? 'Guardando…' : vista.existe ? 'Corregir la sesión' : 'Guardar'}
          </button>
        )}
        {vista?.guardado && (
          <button className="ej-boton ej-pulsable" onClick={() => onVer(vista.fecha)}>Ver la natación</button>
        )}
        <button className="ej-boton ej-pulsable" onClick={() => dialogo.current.close()}>
          {vista?.guardado ? 'Cerrar' : 'Cancelar'}
        </button>
      </div>
    </dialog>
  )
}

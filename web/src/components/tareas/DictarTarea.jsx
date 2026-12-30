import { useCallback, useEffect, useRef, useState } from 'react'
import { interpretarVoz } from '../../api/tareas'
import '../../styles/tareas.css'

const reconocedor = () => window.SpeechRecognition || window.webkitSpeechRecognition

const SIN_SOPORTE = 'Este navegador no admite el reconocimiento de voz. Usa Chrome, Edge o Safari.'
const DENEGADO = 'El micrófono está bloqueado. Permítelo en los ajustes del navegador para este sitio y reinténtalo.'
const FALLOS = {
  'not-allowed': DENEGADO,
  'service-not-allowed': 'El navegador no permite usar el reconocimiento de voz. Revisa el permiso del micrófono o usa Chrome o Edge.',
  'audio-capture': 'No se encuentra ningún micrófono.',
  network: 'El servicio de reconocimiento de voz del navegador no responde. Comprueba la conexión o usa Chrome o Edge.',
  'language-not-supported': 'El navegador no reconoce el español.',
  'no-speech': 'No se ha oído nada.',
}

/** Escucha una frase, la manda al Worker y entrega los campos con onListo. No guarda audio ni tareas. */
export default function DictarTarea({ onCerrar, onListo }) {
  const [fase, setFase] = useState('escuchando') // escuchando | interpretando | fallo
  const [texto, setTexto] = useState('')
  const [fallo, setFallo] = useState('')
  const actual = useRef(null) // el intento en curso; al cancelar o reintentar deja de contar

  const parar = useCallback(() => {
    const intento = actual.current
    actual.current = null
    intento?.rec?.abort()
  }, [])

  const escuchar = useCallback(() => {
    parar()
    setTexto('')
    setFallo('')
    const fallar = (m) => { setFallo(m); setFase('fallo') }
    const Reconocimiento = reconocedor()
    if (!Reconocimiento) return fallar(SIN_SOPORTE)
    setFase('escuchando')
    const rec = new Reconocimiento()
    const intento = { rec }
    actual.current = intento
    let oido = ''
    let error = ''
    rec.lang = 'es-ES'
    rec.interimResults = true
    rec.onresult = (e) => {
      oido = Array.from(e.results, (r) => r[0].transcript).join('').trim()
      if (actual.current === intento) setTexto(oido)
    }
    rec.onerror = (e) => { error = e.error }
    rec.onend = async () => {
      if (actual.current !== intento) return
      if (error || !oido) return fallar(FALLOS[error] ?? (error ? 'No se ha podido reconocer la voz.' : FALLOS['no-speech']))
      setFase('interpretando')
      try {
        const campos = await interpretarVoz(oido)
        if (actual.current !== intento) return
        onListo({
          titulo: campos.titulo,
          prioridad: campos.prioridad,
          fecha_limite: campos.fecha_limite ?? '',
          hora_limite: campos.hora_limite ?? '',
        })
      } catch (err) {
        if (actual.current !== intento) return
        const estado = err.response?.status
        fallar(estado === 404 || estado === 405 ? 'El servidor todavía no admite dictar tareas: falta desplegar el Worker.'
          : err.response?.data?.error || 'No se ha podido interpretar la frase. Comprueba la conexión.')
      }
    }
    try { rec.start() } catch { fallar('No se ha podido usar el micrófono.') }
  }, [parar, onListo])

  // onListo cambia en cada pintado de la página: solo se arranca al abrir
  const arrancar = useRef(escuchar)
  arrancar.current = escuchar
  useEffect(() => {
    arrancar.current()
    return parar
  }, [parar])

  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [onCerrar])

  return (
    <div className="m-overlay" onClick={(e) => { if (e.target === e.currentTarget) onCerrar() }}>
      <div className="m-panel" role="dialog" aria-modal="true" aria-label="Dictar tarea">
        <div className="m-header">
          <h2 className="m-title">Dictar tarea</h2>
          <button className="m-close" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>
        <span className={`material-icons dt-micro${fase === 'escuchando' ? ' escuchando' : ''}`} aria-hidden="true">
          {fase === 'fallo' ? 'mic_off' : 'mic'}
        </span>
        <p className="dt-estado" role="status">
          {fase === 'escuchando' ? 'Escuchando…' : fase === 'interpretando' ? 'Interpretando…' : fallo}
        </p>
        <p className="dt-texto" aria-live="polite">{texto}</p>
        <div className="m-footer">
          <button type="button" className="m-btn-secondary" onClick={onCerrar}>Cancelar</button>
          {fase === 'escuchando' && <button type="button" className="m-btn-primary" onClick={() => actual.current?.rec.stop()}>Listo</button>}
          {fase === 'fallo' && reconocedor() && <button type="button" className="m-btn-primary" onClick={escuchar}>Reintentar</button>}
        </div>
      </div>
    </div>
  )
}

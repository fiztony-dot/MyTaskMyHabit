import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { pedirFotos } from '../../moments/fotosInicio'
import { avanza, CADA_MS, claveDe, paso } from '../../lib/carrusel'
import { Cargando, Fallo, Nota, useCarga } from './comun'

const QUIETO = '(prefers-reduced-motion: reduce)'

const fechaDe = (f) => {
  const d = f.date ? new Date(f.date) : null
  return d && d.getTime() > 0 ? d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
}
export const pieDe = (f) => [f.placeName || f.country, fechaDe(f)].filter(Boolean).join(' · ')

/** La pestaña oculta y "reducir movimiento" del sistema. */
function useEntorno() {
  const leer = () => ({ oculta: document.hidden, reducido: window.matchMedia(QUIETO).matches })
  const [entorno, setEntorno] = useState(() => (typeof document === 'undefined' ? { oculta: false, reducido: false } : leer()))
  useEffect(() => {
    const cambio = () => setEntorno(leer())
    const quieto = window.matchMedia(QUIETO)
    document.addEventListener('visibilitychange', cambio)
    quieto.addEventListener('change', cambio)
    return () => { document.removeEventListener('visibilitychange', cambio); quieto.removeEventListener('change', cambio) }
  }, [])
  return entorno
}

export function Carrusel({ fotos, reintentar }) {
  const [rotas, setRotas] = useState(() => new Set())
  const [vista, setVista] = useState(() => ({ clave: claveDe(fotos[0]), previa: null }))
  const [pausada, setPausada] = useState(false)
  const [encima, setEncima] = useState(false)
  const { oculta, reducido } = useEntorno()

  const porClave = new Map(fotos.map((f) => [claveDe(f), f]))
  const validas = fotos.filter((f) => !rotas.has(claveDe(f)))
  const actual = rotas.has(vista.clave) ? paso(fotos, rotas, vista.clave, 1) : vista.clave
  const siguiente = actual && paso(fotos, rotas, actual, 1)
  const mover = (delta) => setVista({ clave: paso(fotos, rotas, actual, delta), previa: actual })
  const marcha = avanza({ pausada, encima, oculta, reducido })

  useEffect(() => {
    if (!marcha || validas.length < 2) return undefined
    const reloj = setTimeout(() => mover(1), CADA_MS)
    return () => clearTimeout(reloj)
  })

  if (!actual) return <Fallo texto="No se han podido cargar las fotos." onReintentar={reintentar} />

  // La anterior se queda debajo mientras entra la nueva; la siguiente se va cargando sin verse
  const capas = [...new Set([vista.previa, siguiente, actual])].filter((c) => c && !rotas.has(c))
  const foto = porClave.get(actual)
  const pie = pieDe(foto)
  return (
    <div className="in-carrusel" onPointerEnter={() => setEncima(true)} onPointerLeave={() => setEncima(false)}>
      {capas.map((c) => (
        <div key={c} className={`in-capa${c === actual ? ' actual' : c === vista.previa ? ' previa' : ''}`}>
          <img
            src={porClave.get(c).slideshowUrl || porClave.get(c).thumbnailUrl} alt="" decoding="async"
            onLoad={(e) => e.currentTarget.classList.toggle('vertical', e.currentTarget.naturalHeight > e.currentTarget.naturalWidth)}
            onError={() => setRotas((r) => new Set(r).add(c))}
          />
        </div>
      ))}
      <Link className="in-abrir" to={`/moments/foto/${validas.indexOf(foto)}`} state={{ photos: validas }} aria-label={`Ver la foto${pie ? `: ${pie}` : ''}`} />
      {pie && <p className="in-pie">{pie}</p>}
      {validas.length > 1 && (
        <div className="in-mandos">
          <button type="button" aria-label="Foto anterior" onClick={() => { setPausada(true); mover(-1) }}><span className="material-icons" aria-hidden="true">chevron_left</span></button>
          <button type="button" aria-label={pausada ? 'Reanudar' : 'Pausar'} aria-pressed={pausada} onClick={() => setPausada(!pausada)}><span className="material-icons" aria-hidden="true">{pausada ? 'play_arrow' : 'pause'}</span></button>
          <button type="button" aria-label="Foto siguiente" onClick={() => { setPausada(true); mover(1) }}><span className="material-icons" aria-hidden="true">chevron_right</span></button>
        </div>
      )}
    </div>
  )
}

export function Vista({ datos, fallo, cargando, reintentar }) {
  if (cargando) return <Cargando />
  if (fallo) return <Fallo texto="No se han podido cargar las fotos." onReintentar={reintentar} />
  if (!datos) return <><Nota>Entra con tu usuario de OurMoments para ver tus fotos.</Nota><Link className="in-boton" to="/moments">Entrar</Link></>
  if (!datos.length) return <Nota>Todavía no hay fotos.</Nota>
  return <Carrusel fotos={datos} reintentar={reintentar} />
}

export default function ResumenMoments() {
  return <Vista {...useCarga(pedirFotos)} />
}

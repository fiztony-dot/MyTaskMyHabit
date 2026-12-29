import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { datosDe, fotosGuardadas, olvidar, pedirFotos, viendo } from '../../moments/fotosInicio'
import { avanza, CADA_MS, claveDe, paso } from '../../lib/carrusel'
import { Fallo, Nota, useCarga } from './comun'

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

const Espera = () => <div className="in-espera" role="status"><i aria-hidden="true" /><span>Cargando fotos…</span></div>

export function Carrusel({ fotos, reintentar }) {
  const [cargadas, setCargadas] = useState(() => new Set())
  const [datos, setDatos] = useState({})
  const [rotas, setRotas] = useState(() => new Set())
  const [vista, setVista] = useState(() => ({ clave: claveDe(fotos[0]), previa: null }))
  const [pausada, setPausada] = useState(false)
  const [encima, setEncima] = useState(false)
  const { oculta, reducido } = useEntorno()

  // Las favoritas, completadas con lo que se sabe de cada una
  const completas = fotos.map((f) => ({ ...f, ...datos[claveDe(f)] }))
  const porClave = new Map(completas.map((f) => [claveDe(f), f]))
  const validas = completas.filter((f) => !rotas.has(claveDe(f)))
  const actual = rotas.has(vista.clave) ? paso(fotos, rotas, vista.clave, 1) : vista.clave
  const siguiente = actual && paso(fotos, rotas, actual, 1)
  const mover = (delta) => setVista({ clave: paso(fotos, rotas, actual, delta), previa: actual })
  const marcha = avanza({ pausada, encima, oculta, reducido })

  useEffect(() => {
    if (!marcha || validas.length < 2) return undefined
    const reloj = setTimeout(() => mover(1), CADA_MS)
    return () => clearTimeout(reloj)
    // Solo cambiar de foto o detenerse reinicia la cuenta, no que lleguen datos o imágenes
  }, [marcha, actual, rotas])

  // Fecha y lugar de la que se ve y de la siguiente: llegan después y no retrasan la foto
  const lista = Boolean(actual) && cargadas.has(actual)
  useEffect(() => {
    let vigente = true
    for (const c of [actual, lista && siguiente]) {
      const foto = fotos.find((f) => claveDe(f) === c)
      if (!foto) continue
      if (c === actual) viendo(foto)
      datosDe(foto).then((d) => {
        if (!vigente || !d) return
        if (d.resourceType === 'video') setRotas((r) => new Set(r).add(c))
        else setDatos((antes) => ({ ...antes, [c]: d }))
      })
    }
    return () => { vigente = false }
  }, [actual, siguiente, lista])

  if (!actual) return <Fallo texto="No se han podido cargar las fotos." onReintentar={reintentar} />

  // La anterior se queda debajo mientras entra la nueva; la siguiente se va cargando sin verse
  // La siguiente no compite con la primera: se pide cuando la que se ve ya está
  const capas = [...new Set([vista.previa, lista && siguiente, actual])].filter((c) => c && !rotas.has(c))
  const foto = porClave.get(actual)
  const pie = pieDe(foto)
  return (
    <div className="in-carrusel" onPointerEnter={() => setEncima(true)} onPointerLeave={() => setEncima(false)}>
      {!lista && !vista.previa && <Espera />}
      {capas.map((c) => (
        <div key={c} className={`in-capa${c === actual ? ' actual' : c === vista.previa ? ' previa' : ''}`}>
          <img
            src={porClave.get(c).slideshowUrl || porClave.get(c).thumbnailUrl} alt="" decoding="async"
            onLoad={(e) => {
              e.currentTarget.classList.toggle('vertical', e.currentTarget.naturalHeight > e.currentTarget.naturalWidth)
              setCargadas((l) => new Set(l).add(c))
            }}
            onError={(e) => {
              // Si no existe la versión de 1080, la miniatura; si tampoco, se salta
              const { thumbnailUrl } = porClave.get(c)
              if (e.currentTarget.getAttribute('src') !== thumbnailUrl) e.currentTarget.src = thumbnailUrl
              else setRotas((r) => new Set(r).add(c))
            }}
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
  if (cargando) return <Espera />
  if (fallo) return <Fallo texto="No se han podido cargar las fotos." onReintentar={reintentar} />
  if (!datos) return <><Nota>Entra con tu usuario de OurMoments para ver tus fotos.</Nota><Link className="in-boton" to="/moments">Entrar</Link></>
  if (!datos.fotos.length) return <Nota>No hay favoritas en {datos.coleccion}</Nota>
  return <Carrusel fotos={datos.fotos} reintentar={reintentar} />
}

function Pedir() {
  const carga = useCarga(pedirFotos)
  return <Vista {...carga} reintentar={() => { olvidar(); carga.reintentar() }} />
}

export default function ResumenMoments() {
  // Si ya se pidieron en esta sesión, el carrusel sale al momento
  const [ya, setYa] = useState(fotosGuardadas)
  return ya ? <Vista datos={ya} reintentar={() => { olvidar(); setYa(undefined) }} /> : <Pedir />
}

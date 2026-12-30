import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import Rail from '../components/layout/Rail'
import CabeceraModulo from '../components/layout/CabeceraModulo'
import { moduloPorClave } from '../components/layout/modulos'
import SidebarEjercicio from '../components/ejercicio/SidebarEjercicio'
import { corregir, getCorrecciones, getDatos, mensajeDe } from '../api/myfood'
import { Editar, Pendientes } from '../components/myfood/Correcciones'
import Informes from '../components/myfood/Informes'
import * as C from '../lib/myfood/calc.js'
import { montar } from '../lib/myfood/montar'
import { resumenHtml } from '../lib/myfood/resumen.js'
import { PESTANAS, avisosDatos, cuerpo, fechaDatos, filtrar, nuevaVista, pulsar } from '../lib/myfood/vistas.js'
import { useAuth } from '../hooks/useAuth'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/newsreader/latin-400.css'
import '@fontsource/newsreader/latin-500.css'
import '../styles/tokens-rediseno.css'
import '../styles/myfood.css'

// Lo último que llegó, para no volver a pedirlo al cambiar de pestaña. Solo en memoria: nada en el navegador
let cargado = null
const SECCIONES = [...PESTANAS, ['informes', 'Informes']]

function useDatos() {
  const [estado, setEstado] = useState(() => cargado ?? { datos: null, fallo: null, cargando: true })
  const actualizar = useCallback(async () => {
    setEstado((e) => ({ ...e, fallo: null, cargando: true }))
    try {
      const [crudo, correcciones] = await Promise.all([getDatos(), pedirCorrecciones()])
      cargado = { ...montar(crudo, correcciones), fallo: null, cargando: false }
      setEstado(cargado)
    } catch (e) {
      cargado = null
      setEstado({ datos: null, fallo: mensajeDe(e), cargando: false })
    }
  }, [])
  // tras editar, cancelar o deshacer: solo cambian las correcciones
  const corregido = useCallback(async () => {
    const correcciones = await pedirCorrecciones()
    setEstado((e) => {
      cargado = { ...e, ...montar(e.crudo, correcciones) }
      return cargado
    })
  }, [])
  useEffect(() => {
    actualizar()
    const alVolver = () => { if (!document.hidden) actualizar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [actualizar])
  return { ...estado, actualizar, corregido }
}

// si las correcciones fallan, lo demás se ve igual
const pedirCorrecciones = () => getCorrecciones().then((r) => r.correcciones ?? []).catch(() => [])

export default function MyFood() {
  const { user } = useAuth()
  // El Worker es quien lo exige; esto solo evita enseñar una sección que no va a cargar
  if (user && !user.myfood) return <Navigate to="/tareas" replace />
  return <Seccion />
}

function Seccion() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const { vista: sub = 'resumen' } = useParams()
  const [menu, setMenu] = useState(false)
  const [, repintar] = useReducer((x) => x + 1, 0)
  const { datos, correcciones, fallo, cargando, actualizar, corregido } = useDatos()
  const [editando, setEditando] = useState(null)

  const hoy = C.diaEnCurso(datos)
  const vista = useRef(null)
  const hoyPintado = useRef(hoy)
  // los macros del Resumen, en % de entrada; se recuerda lo último elegido
  vista.current ??= { ...nuevaVista(hoy), macros: localStorage.getItem('mf-macros') === 'g' ? 'g' : 'pct' }
  if (hoyPintado.current !== hoy) {
    if (vista.current.ancla === hoyPintado.current) vista.current.ancla = hoy
    hoyPintado.current = hoy
  }
  // a medianoche (de España) el día en curso pasa a estar terminado
  useEffect(() => {
    const reloj = setInterval(() => { if (C.diaEnCurso(datos) !== hoyPintado.current) repintar() }, 60_000)
    return () => clearInterval(reloj)
  }, [datos])

  const contenido = useRef(null)
  const foco = useRef(null)
  const pestana = SECCIONES.some(([k]) => k === sub) ? sub : 'resumen'
  const enInformes = pestana === 'informes'
  const html = !datos || enInformes ? '' : pestana === 'resumen' ? resumenHtml(datos, vista.current, hoy) : cuerpo(datos, vista.current, hoy, pestana)
  useLayoutEffect(() => {
    if (!contenido.current) return
    if (pestana === 'alimentos') filtrar(contenido.current, vista.current.buscar)
    if (foco.current) contenido.current.querySelector(foco.current)?.focus()
    foco.current = null
  })

  // la comparación del balance se cierra al pulsar fuera o con Escape, y dice las cifras del día señalado
  useEffect(() => {
    const cerrar = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape') return
      if (e.type === 'keydown') document.querySelector('.mf-detalle-cerrar')?.click()
      for (const d of document.querySelectorAll('.mf-res-balance[open]')) if (e.type === 'keydown' || !d.contains(e.target) || e.target.closest('.mf-bal-velo')) d.open = false
    }
    const senalar = (e) => {
      if (e.type === 'click' && e.target.closest?.('.mf-bal-cerrar')) e.target.closest('details').open = false
      const dia = e.target.closest?.('.mf-bal-dia')
      if (dia) dia.closest('.mf-res-desglose').querySelector('.mf-bal-lectura').textContent = dia.dataset.dicho
    }
    const senales = ['pointerover', 'focusin', 'click']
    for (const s of senales) document.addEventListener(s, senalar)
    document.addEventListener('pointerdown', cerrar)
    document.addEventListener('keydown', cerrar)
    return () => {
      document.removeEventListener('pointerdown', cerrar)
      document.removeEventListener('keydown', cerrar)
      for (const s of senales) document.removeEventListener(s, senalar)
    }
  }, [])

  const ir = (clave) => navigate(clave === 'resumen' ? '/myfood' : `/myfood/${clave}`)
  const pulsado = (e) => {
    const b = e.target.closest('button, a, tr[data-clave]')
    if (!b) return
    if (b.tagName === 'A') e.preventDefault()
    // lo propio del Resumen: una semana o un mes abren su periodo; un alimento o una desviación, su pestaña
    const { abre, t, verAlimento, ver, editar, anotado, campos } = b.dataset
    if (anotado) {
      const ficha = datos.fichas.find((f) => f.ref === anotado)
      const cambios = Object.fromEntries(campos.split(' ').map((c) => [c, ficha.n[C.CAMPOS.indexOf(c)]]))
      return corregir({ ficha: anotado, cambios, apuntes: true }).then(corregido, (err) => window.alert(mensajeDe(err)))
    }
    if (editar) return setEditando(editar)
    const { responder, ficha } = b.dataset
    if (responder) {
      // una corrección por alimento: «Aceptar los N seguros» trae varios
      b.disabled = true
      return Promise.all(ficha.split(' ').map((ref) => corregir({ ficha: ref, cambios: { completar: responder }, apuntes: false })))
        .then(corregido, (err) => { window.alert(mensajeDe(err)); return corregido() })
    }
    if (b.dataset.macros) {
      vista.current.macros = b.dataset.macros
      localStorage.setItem('mf-macros', b.dataset.macros)
      return repintar()
    }
    if (abre) { Object.assign(vista.current, { periodo: abre, ancla: t }); return repintar() }
    if (verAlimento !== undefined) { Object.assign(vista.current, { alimento: verAlimento, buscar: '' }); return ir('alimentos') }
    if (ver) return ir(ver)
    const r = pulsar(vista.current, b.dataset, pestana)
    if (r === null) return
    if (r === 'diario') return ir('diario')
    foco.current = typeof r === 'string' ? r : null
    repintar()
  }
  const escrito = (e) => {
    if (e.target.id !== 'buscar') return
    vista.current.buscar = e.target.value
    filtrar(contenido.current, e.target.value)
  }

  const avisos = avisosDatos(datos, hoy)
  // los datos de un informe llevan a su día en el Diario o a su alimento
  const irADia = (d) => { Object.assign(vista.current, { dia: d, ancla: d }); ir('diario') }
  const irAAlimento = (clave, dias) => {
    Object.assign(vista.current, { alimento: clave, buscar: '', ...(dias?.length ? { ancla: dias.at(-1) } : {}) })
    ir('alimentos')
  }

  return (
    <AppLayout
      rail={<Rail onMenuOpen={() => setMenu(true)} />}
      sidebarOpen={menu}
      onCloseSidebar={() => setMenu(false)}
      sidebarCollapsed
      sidebar={<SidebarEjercicio titulo={moduloPorClave('myfood').nombre} onLogout={logout} />}
    >
      <main className={`mf-raiz${pestana === 'resumen' || pestana === 'analisis' ? ` mf-${pestana}` : ''}`}>
        <div className="mf-hoja">
          <CabeceraModulo modulo="myfood">
            <nav className="mf-pestanas" aria-label="MyFood">
              {SECCIONES.map(([clave, texto]) => (
                <button key={clave} aria-current={clave === pestana ? 'page' : undefined} onClick={() => ir(clave)}>{texto}</button>
              ))}
            </nav>
            <span className="mf-fecha">{datos ? `Datos del móvil: ${fechaDatos(datos, hoy)}` : ''}</span>
            <button className="mf-actualizar" aria-label="Actualizar" title="Actualizar" onClick={actualizar}>
              <span className="material-icons" aria-hidden="true">refresh</span>
            </button>
          </CabeceraModulo>

          {avisos.map((t) => <p key={t} className="aviso" role="status" dangerouslySetInnerHTML={{ __html: t }} />)}

          {cargando && !datos && <p className="nota" role="status">Cargando MyFood…</p>}
          {fallo && (
            <section className="tarjeta" role="alert">
              <p>{fallo}</p>
              <div><button className="mf-boton" onClick={actualizar}>Reintentar</button></div>
            </section>
          )}
          {!cargando && !fallo && !datos && (
            <section className="tarjeta"><p className="nota">Todavía no ha llegado ningún envío. En el móvil: Ajustes → Enviar a la web.</p></section>
          )}
          {datos && correcciones?.length > 0 && <Pendientes lista={correcciones} onCambio={corregido} conLista={pestana === 'alimentos'} />}
          {datos && enInformes && <Informes datos={datos} hoy={hoy} vista={vista.current} onDia={irADia} onAlimento={irAAlimento} />}
          {datos && !enInformes && <div key="datos" className="mf-contenido" ref={contenido} onClick={pulsado} onInput={escrito} dangerouslySetInnerHTML={{ __html: html }} />}
        </div>
        {editando && datos?.fichas?.some((f) => f.ref === editando) && (
          <Editar ficha={datos.fichas.find((f) => f.ref === editando)} pendiente={datos.pendientes.has(editando)} onCerrar={() => setEditando(null)} onGuardado={corregido} />
        )}
      </main>
    </AppLayout>
  )
}

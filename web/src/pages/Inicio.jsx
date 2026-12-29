import { Component, Fragment, Suspense } from 'react'
import { Link, Navigate } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import Rail from '../components/layout/Rail'
import CabeceraModulo from '../components/layout/CabeceraModulo'
import { Cargando, Fallo } from '../components/inicio/comun'
import { esMovil, MODULOS, rutaUltimoModulo } from '../components/layout/modulos'
import { useAuth } from '../hooks/useAuth'
import '../styles/inicio.css'

/** Un resumen que falla al pintarse se queda en su bloque. */
class BloqueSeguro extends Component {
  state = { fallo: false, intento: 0 }

  static getDerivedStateFromError(error) {
    return { fallo: true, descarga: error?.descarga === true }
  }

  reintentar = () => {
    if (this.state.descarga) window.location.reload()
    else this.setState((s) => ({ fallo: false, intento: s.intento + 1 }))
  }

  render() {
    if (this.state.fallo) return <Fallo texto={`No se ha podido mostrar el resumen de ${this.props.nombre}.`} onReintentar={this.reintentar} />
    return <Fragment key={this.state.intento}>{this.props.children}</Fragment>
  }
}

const fechaDeHoy = () => {
  const t = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export default function Inicio() {
  const { user } = useAuth()
  // Inicio es solo de escritorio: en el móvil se abre el último módulo, como antes
  if (esMovil()) return <Navigate to={rutaUltimoModulo()} replace />
  const modulos = MODULOS.filter((m) => m.resumen && (!m.privado || user?.[m.clave]))

  return (
    <AppLayout
      rail={<Rail />}
      sidebarCollapsed
      cabecera={<CabeceraModulo modulo="inicio" subtitulo={fechaDeHoy()} />}
    >
      <main className="in-hoja">
        <div className="in-rejilla">
          {modulos.map((m) => (
            <section key={m.clave} className={`in-bloque in-${m.clave}`} aria-label={m.nombre}>
              <header>
                <h2>{m.nombre}</h2>
                <Link to={m.ruta} aria-label={`Abrir ${m.nombre}`}>Abrir</Link>
              </header>
              <BloqueSeguro nombre={m.nombre}><Suspense fallback={<Cargando />}><m.resumen /></Suspense></BloqueSeguro>
            </section>
          ))}
        </div>
      </main>
    </AppLayout>
  )
}

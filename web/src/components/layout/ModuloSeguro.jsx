import { Component, Fragment, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import AppLayout from './AppLayout'
import Rail from './Rail'
import CabeceraModulo from './CabeceraModulo'
import SidebarEjercicio from '../ejercicio/SidebarEjercicio'
import { moduloPorClave } from './modulos'

/** Lo que se ve si un módulo falla: su cabecera y el aviso, con el menú de siempre. */
function ModuloCaido({ modulo, onReintentar }) {
  const { logout } = useAuth()
  const [menu, setMenu] = useState(false)

  return (
    <AppLayout
      rail={<Rail onMenuOpen={() => setMenu(true)} />}
      sidebarOpen={menu}
      onCloseSidebar={() => setMenu(false)}
      sidebarCollapsed
      sidebar={<SidebarEjercicio titulo={moduloPorClave(modulo).nombre} onLogout={logout} />}
      cabecera={<CabeceraModulo modulo={modulo} />}
    >
      {/* .t-error es de tareas.css, que va en el mismo paquete de estilos */}
      <div className="t-error" role="alert">
        <p>No se ha podido mostrar {moduloPorClave(modulo).nombre}.</p>
        <button type="button" onClick={onReintentar}>Reintentar</button>
      </div>
    </AppLayout>
  )
}

/** Aísla cada módulo: un fallo al pintarlo no se lleva por delante el menú ni los demás. */
export default class ModuloSeguro extends Component {
  state = { fallo: false, intento: 0 }

  static getDerivedStateFromError() {
    return { fallo: true }
  }

  reintentar = () => this.setState((s) => ({ fallo: false, intento: s.intento + 1 }))

  render() {
    const { modulo, children } = this.props
    if (this.state.fallo) return <ModuloCaido modulo={modulo} onReintentar={this.reintentar} />
    return <Fragment key={this.state.intento}>{children}</Fragment>
  }
}

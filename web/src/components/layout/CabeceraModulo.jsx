import { Link } from 'react-router-dom'
import Icono from './Icono'
import logo from '../../assets/logo-menu.webp'
import { moduloPorClave } from './modulos'
import '../../styles/marco.css'

/** La cabecera de las cuatro páginas. [children] son los controles de la página, a la derecha. */
export default function CabeceraModulo({ modulo, subtitulo, children }) {
  const m = moduloPorClave(modulo)
  const bajo = subtitulo ?? m.subtitulo
  return (
    <header className="cm">
      <span className="cm-icono"><Icono nombre={m.clave} tam={30} /></span>
      {/* title: en ventanas bajas el subtítulo no se ve */}
      <div className="cm-texto" title={bajo}>
        <div className="cm-sobre">
          <Link to="/" className="cm-logo" aria-label="Ir al inicio"><img src={logo} alt="" width="20" height="20" /></Link>
          {m.sobre ?? 'Módulo'}
        </div>
        <h1 className="cm-nombre">{m.nombre}</h1>
        <p className="cm-subtitulo">{bajo}</p>
      </div>
      <div className="cm-controles">{children}</div>
    </header>
  )
}

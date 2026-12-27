import Icono from './Icono'
import { MODULOS } from './modulos'
import '../../styles/marco.css'

/** La cabecera de las cuatro páginas. [children] son los controles de la página, a la derecha. */
export default function CabeceraModulo({ modulo, children }) {
  const m = MODULOS.find((x) => x.clave === modulo)
  return (
    <header className="cm">
      <span className="cm-icono"><Icono nombre={m.clave} tam={30} /></span>
      {/* title: en ventanas bajas el subtítulo no se ve */}
      <div className="cm-texto" title={m.subtitulo}>
        <div className="cm-sobre">Módulo</div>
        <h1 className="cm-nombre">{m.nombre}</h1>
        <p className="cm-subtitulo">{m.subtitulo}</p>
      </div>
      <div className="cm-controles">{children}</div>
    </header>
  )
}

import '../../styles/layout.css'

export default function AppLayout({ rail, sidebarOpen, onCloseSidebar, sidebar, children, sidebarCollapsed, sidebarIconOnly, cabecera }) {
  let sidebarClass = 'app-sidebar'
  if (sidebarOpen)    sidebarClass += ' sidebar-open'
  if (sidebarCollapsed) sidebarClass += ' sidebar-collapsed'
  if (sidebarIconOnly && !sidebarCollapsed) sidebarClass += ' sidebar-icon-only'

  const cuerpo = (
    <>
      <div className={sidebarClass}>
        {sidebar}
      </div>

      <div
        className={`sidebar-overlay${sidebarOpen ? ' sidebar-open' : ''}`}
        onClick={onCloseSidebar}
        aria-hidden="true"
      />

      <div className="app-panel">
        {children}
      </div>
    </>
  )

  return (
    <div className={`app-layout${rail ? ' has-rail' : ''}`}>
      {rail}
      {/* Con [cabecera], va por encima de la barra secundaria: así queda donde en las demás páginas */}
      {cabecera ? (
        <div className="app-columna">
          <div className="app-cabecera"><div className="cm-hoja">{cabecera}</div></div>
          <div className="app-fila">{cuerpo}</div>
        </div>
      ) : cuerpo}
    </div>
  )
}

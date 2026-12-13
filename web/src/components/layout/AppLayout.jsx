import '../../styles/layout.css'

export default function AppLayout({ rail, sidebarOpen, onCloseSidebar, sidebar, children, sidebarCollapsed }) {
  return (
    <div className={`app-layout${rail ? ' has-rail' : ''}`}>
      {/* Rail de apps (opcional) */}
      {rail}

      {/* Sidebar de la app activa */}
      <div className={`app-sidebar${sidebarOpen ? ' sidebar-open' : ''}${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
        {sidebar}
      </div>

      {/* Overlay móvil */}
      <div
        className={`sidebar-overlay${sidebarOpen ? ' sidebar-open' : ''}`}
        onClick={onCloseSidebar}
        aria-hidden="true"
      />

      {/* Panel de contenido */}
      <div className="app-panel">
        {children}
      </div>
    </div>
  )
}

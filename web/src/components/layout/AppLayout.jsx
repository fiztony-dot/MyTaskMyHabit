import '../../styles/layout.css'

export default function AppLayout({ rail, sidebarOpen, onCloseSidebar, sidebar, children, sidebarCollapsed, sidebarIconOnly }) {
  let sidebarClass = 'app-sidebar'
  if (sidebarOpen)    sidebarClass += ' sidebar-open'
  if (sidebarCollapsed) sidebarClass += ' sidebar-collapsed'
  if (sidebarIconOnly && !sidebarCollapsed) sidebarClass += ' sidebar-icon-only'

  return (
    <div className={`app-layout${rail ? ' has-rail' : ''}`}>
      {rail}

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
    </div>
  )
}

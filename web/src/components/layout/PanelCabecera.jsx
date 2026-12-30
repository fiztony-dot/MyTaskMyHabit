import CabeceraModulo from './CabeceraModulo'
import '../../styles/layout.css'

/** La cabecera de Tareas: la del módulo, con el filtro que se está viendo y sus botones. */
export default function PanelCabecera({
  titulo,
  count,
  realtimeConectado,
  searchOpen,
  sortActive,
  expandirCtrl,
  onSearch,
  onSort,
  onExpandirTodas,
  onNuevaTarea,
  onDictar,
}) {
  const boton = (icono, etiqueta, onClick, activo) => (
    <button type="button" className={`cm-boton${activo ? ' activo' : ''}`} onClick={onClick} aria-label={etiqueta} title={etiqueta}>
      <span className="material-icons" aria-hidden="true">{icono}</span>
    </button>
  )

  return (
    <CabeceraModulo modulo="tareas">
      <span className="cm-texto-control" aria-live="polite" title={realtimeConectado ? 'Realtime activo' : undefined}>
        {titulo}{count != null && ` · ${count} ${count !== 1 ? 'tareas' : 'tarea'}`}
      </span>
      <span className="cm-botones">
        {boton(searchOpen ? 'close' : 'search', searchOpen ? 'Cerrar búsqueda' : 'Buscar', onSearch, searchOpen)}
        {boton('swap_vert', 'Ordenar y agrupar', onSort, sortActive)}
        {boton(expandirCtrl?.open ? 'unfold_less' : 'unfold_more', expandirCtrl?.open ? 'Colapsar todas' : 'Expandir todas', onExpandirTodas)}
        {boton('mic', 'Dictar tarea', onDictar)}
        {boton('add', 'Nueva tarea', onNuevaTarea)}
      </span>
    </CabeceraModulo>
  )
}

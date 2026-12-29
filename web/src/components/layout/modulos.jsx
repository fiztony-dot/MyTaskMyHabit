import { diferido } from '../diferido'

const ResumenTareas = diferido(() => import('../inicio/ResumenTareas'))
const ResumenHabitos = diferido(() => import('../inicio/ResumenHabitos'))
const ResumenEjercicio = diferido(() => import('../inicio/ResumenEjercicio'))
const ResumenFood = diferido(() => import('../inicio/ResumenFood'))
const ResumenViajes = diferido(() => import('../inicio/ResumenViajes'))
const ResumenMoments = diferido(() => import('../inicio/ResumenMoments'))

/**
 * Registro de módulos: el único sitio con el nombre, subtítulo, icono, ruta y resumen de cada uno.
 * De aquí salen el menú, las cabeceras, las barras laterales, Inicio y la pantalla de entrada.
 * El orden es el del menú. [resumen] es su bloque de Inicio. Los [privado] solo los ve su dueño.
 * [patron] es la ruta con sus parámetros, si los tiene. Para añadir uno, ver PROYECTO_PWA.md.
 */
export const MODULOS = [
  {
    clave: 'inicio', nombre: 'Inicio', ruta: '/inicio', app: 'inicio', soloEscritorio: true, sobre: 'Hoy',
    subtitulo: 'Lo de hoy, de un vistazo',
    icono: <path d="M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6" />,
  },
  {
    clave: 'tareas', nombre: 'MyTasks', ruta: '/tareas', app: 'task',
    resumen: ResumenTareas,
    subtitulo: 'Tus tareas pendientes y su calendario',
    icono: <><path d="M9.5 6h11M9.5 12h11M9.5 18h11" /><path d="M3.5 6l1.4 1.4L7.3 4.9M3.5 12l1.4 1.4 2.4-2.5M3.5 18l1.4 1.4 2.4-2.5" /></>,
  },
  {
    clave: 'habitos', nombre: 'MyHabits', ruta: '/habitos', patron: '/habitos/:id?', app: 'habitos',
    resumen: ResumenHabitos,
    subtitulo: 'Análisis de cumplimiento: ranking, categorías y evolución de cada hábito',
    icono: <><path d="M20 12a8 8 0 0 1-13.7 5.6" /><path d="M4 12a8 8 0 0 1 13.7-5.6" /><path d="M18 3v4h-4" /><path d="M6 21v-4h4" /><path d="M9.5 12.2l1.8 1.8 3.2-3.6" /></>,
  },
  {
    clave: 'ejercicio', nombre: 'MyExercise', ruta: '/ejercicio', patron: '/ejercicio/:vista?', app: 'ejercicio',
    resumen: ResumenEjercicio,
    subtitulo: 'Entrenamientos del reloj y bitácora de natación, por deporte y periodo',
    icono: <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />,
  },
  {
    clave: 'myfood', nombre: 'MyFood', ruta: '/myfood', patron: '/myfood/:vista?', app: 'myfood', privado: true,
    resumen: ResumenFood,
    subtitulo: 'Lo que comes: resumen, diario, alimentos, análisis e informes',
    icono: <><path d="M7 3v7a2 2 0 0 0 4 0V3M9 3v18" /><path d="M17 21V3c-2.2 1.4-3.5 4-3.5 7.5V14H17" /></>,
  },
  {
    clave: 'viajes', nombre: 'MyTravels', ruta: '/travel', app: 'travel',
    resumen: ResumenViajes,
    subtitulo: 'Mapa de los lugares que has visitado',
    icono: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c2.8 2.6 4 5.6 4 9s-1.2 6.4-4 9c-2.8-2.6-4-5.6-4-9s1.2-6.4 4-9z" /></>,
  },
  {
    clave: 'moments', nombre: 'MyMoments', ruta: '/moments', patron: '/moments/*', app: 'moments', soloEscritorio: true,
    resumen: ResumenMoments,
    subtitulo: 'Las fotos de la familia: álbumes, sitios, personas y recuerdos',
    icono: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8.5" cy="10" r="1.6" /><path d="M21 16l-5-5-8 8" /></>,
  },
]

export const moduloPorClave = (clave) => MODULOS.find((m) => m.clave === clave)

/** El módulo al que pertenece una dirección, o undefined. Categorías cuelga de Tareas. */
export const moduloDeRuta = (ruta) => (ruta === '/categorias' ? moduloPorClave('tareas')
  : MODULOS.find((m) => ruta === m.ruta || ruta.startsWith(`${m.ruta}/`)))

export const esMovil = () => window.matchMedia('(max-width: 767px)').matches

/** La ruta del último módulo abierto (en el móvil, donde no hay Inicio). */
export function rutaUltimoModulo() {
  let app = null
  try { app = localStorage.getItem('mtmh_app') } catch {}
  return (MODULOS.find((m) => !m.soloEscritorio && m.app === app) ?? moduloPorClave('tareas')).ruta
}

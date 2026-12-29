/**
 * Registro de módulos: el único sitio con el nombre, subtítulo, icono y ruta de cada uno.
 * De aquí salen el menú, las cabeceras, las barras laterales y la pantalla de entrada.
 * Los [privado] solo los ve su dueño. [patron] es la ruta con sus parámetros, si los tiene.
 * El primero es el módulo por defecto. Para añadir uno, ver PROYECTO_PWA.md.
 */
export const MODULOS = [
  {
    clave: 'tareas', nombre: 'MyTasks', ruta: '/tareas', app: 'task',
    subtitulo: 'Tus tareas pendientes y su calendario',
    icono: <><path d="M9.5 6h11M9.5 12h11M9.5 18h11" /><path d="M3.5 6l1.4 1.4L7.3 4.9M3.5 12l1.4 1.4 2.4-2.5M3.5 18l1.4 1.4 2.4-2.5" /></>,
  },
  {
    clave: 'viajes', nombre: 'MyTravels', ruta: '/travel', app: 'travel',
    subtitulo: 'Mapa de los lugares que has visitado',
    icono: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c2.8 2.6 4 5.6 4 9s-1.2 6.4-4 9c-2.8-2.6-4-5.6-4-9s1.2-6.4 4-9z" /></>,
  },
  {
    clave: 'habitos', nombre: 'MyHabits', ruta: '/habitos', patron: '/habitos/:id?', app: 'habitos',
    subtitulo: 'Análisis de cumplimiento: ranking, categorías y evolución de cada hábito',
    icono: <><path d="M20 12a8 8 0 0 1-13.7 5.6" /><path d="M4 12a8 8 0 0 1 13.7-5.6" /><path d="M18 3v4h-4" /><path d="M6 21v-4h4" /><path d="M9.5 12.2l1.8 1.8 3.2-3.6" /></>,
  },
  {
    clave: 'ejercicio', nombre: 'MyExercise', ruta: '/ejercicio', patron: '/ejercicio/:vista?', app: 'ejercicio',
    subtitulo: 'Entrenamientos del reloj y bitácora de natación, por deporte y periodo',
    icono: <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />,
  },
  {
    clave: 'myfood', nombre: 'MyFood', ruta: '/myfood', patron: '/myfood/:vista?', app: 'myfood', privado: true,
    subtitulo: 'Lo que comes: resumen, diario, alimentos, análisis e informes',
    icono: <><path d="M7 3v7a2 2 0 0 0 4 0V3M9 3v18" /><path d="M17 21V3c-2.2 1.4-3.5 4-3.5 7.5V14H17" /></>,
  },
]

export const moduloPorClave = (clave) => MODULOS.find((m) => m.clave === clave)

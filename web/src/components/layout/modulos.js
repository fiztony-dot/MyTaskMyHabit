/** Los módulos: los usan la barra lateral, la cabecera y la pantalla de entrada. Los [privado] solo los ve su dueño. */
export const MODULOS = [
  { clave: 'tareas', nombre: 'Tareas', ruta: '/tareas', app: 'task', subtitulo: 'Tus tareas pendientes y su calendario' },
  { clave: 'viajes', nombre: 'Viajes', ruta: '/travel', app: 'travel', subtitulo: 'Mapa de los lugares que has visitado' },
  { clave: 'habitos', nombre: 'Hábitos', ruta: '/habitos', app: 'habitos', subtitulo: 'Análisis de cumplimiento: ranking, categorías y evolución de cada hábito' },
  { clave: 'ejercicio', nombre: 'Ejercicio', ruta: '/ejercicio', app: 'ejercicio', subtitulo: 'Entrenamientos del reloj y bitácora de natación, por deporte y periodo' },
  { clave: 'myfood', nombre: 'MyFood', ruta: '/myfood', app: 'myfood', subtitulo: 'Lo que comes: resumen, diario, alimentos, análisis e informes', privado: true },
]

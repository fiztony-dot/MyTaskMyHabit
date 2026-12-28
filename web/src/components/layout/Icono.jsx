// Iconos de trazo del marco, en línea y del color del texto
const TRAZOS = {
  tareas: <><path d="M9.5 6h11M9.5 12h11M9.5 18h11" /><path d="M3.5 6l1.4 1.4L7.3 4.9M3.5 12l1.4 1.4 2.4-2.5M3.5 18l1.4 1.4 2.4-2.5" /></>,
  viajes: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c2.8 2.6 4 5.6 4 9s-1.2 6.4-4 9c-2.8-2.6-4-5.6-4-9s1.2-6.4 4-9z" /></>,
  habitos: <><path d="M20 12a8 8 0 0 1-13.7 5.6" /><path d="M4 12a8 8 0 0 1 13.7-5.6" /><path d="M18 3v4h-4" /><path d="M6 21v-4h4" /><path d="M9.5 12.2l1.8 1.8 3.2-3.6" /></>,
  ejercicio: <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />,
  myfood: <><path d="M7 3v7a2 2 0 0 0 4 0V3M9 3v18" /><path d="M17 21V3c-2.2 1.4-3.5 4-3.5 7.5V14H17" /></>,
  // El tema se ve en el icono: automático, claro u oscuro
  temaAuto: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none" /></>,
  temaClaro: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8" /></>,
  temaOscuro: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />,
  contrasena: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /><path d="M12 14.5v2" /></>,
  salir: <><path d="M10 4H5v16h5" /><path d="M15 8l4 4-4 4" /><path d="M19 12H9" /></>,
}

export default function Icono({ nombre, tam = 24 }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {TRAZOS[nombre]}
    </svg>
  )
}

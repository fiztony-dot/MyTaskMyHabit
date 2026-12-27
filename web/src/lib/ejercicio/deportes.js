// Deportes del panel. La actividad de una sesión es su etiqueta manual y, si no, su tipo de Health Connect.

const TIPOS = {
  0: 'Entrenamiento libre', 8: 'Bicicleta', 9: 'Bicicleta estática', 37: 'Senderismo', 56: 'Carrera',
  70: 'Fuerza', 73: 'Natación', 74: 'Natación', 79: 'Caminata', 81: 'Halterofilia',
}

// El color es una variable de styles/tokens-rediseno.css
export const DEPORTES = {
  nat: { nombre: 'Natación', color: 'var(--rd-dep-nat)' },
  fue: { nombre: 'Fuerza', color: 'var(--rd-dep-fue)' },
  pad: { nombre: 'Pádel', color: 'var(--rd-dep-pad)' },
  sen: { nombre: 'Senderismo', color: 'var(--rd-dep-sen)' },
  spi: { nombre: 'Spinning', color: 'var(--rd-dep-spi)' },
  lib: { nombre: 'Entrenamiento libre', color: 'var(--rd-dep-lib)' },
}

const POR_NOMBRE = {
  'natación': 'nat', fuerza: 'fue', halterofilia: 'fue', 'pádel': 'pad', senderismo: 'sen',
  spinning: 'spi', 'bicicleta estática': 'spi', 'entrenamiento libre': 'lib',
}

export const actividadDe = (s) => s.etiqueta?.trim() || TIPOS[s.tipo] || `Tipo ${s.tipo}`

/**
 * El catálogo de deportes que aparecen en [actividades]. Los seis conocidos tienen clave fija; el resto
 * (Caminata, Running o lo que se haya etiquetado) va como «x1», «x2»…: la dirección nunca lleva texto libre.
 */
export function catalogo(actividades) {
  const otros = [...new Set(actividades.filter((a) => !POR_NOMBRE[a.toLowerCase()]))].sort((a, b) => a.localeCompare(b, 'es'))
  const deportes = { ...DEPORTES }
  otros.forEach((nombre, i) => { deportes[`x${i + 1}`] = { nombre, color: `var(--rd-dep-otro${(i % 3) + 1})` } })
  const clave = (actividad) => POR_NOMBRE[actividad.toLowerCase()] ?? `x${otros.indexOf(actividad) + 1}`
  return { deportes, clave }
}

// Mapeo icono Material Icon → color, replicado de obtenerColorIcono() en CategoriaUI.kt (Android)
export // Los colores viven en styles/tokens-rediseno.css: aquí solo qué variable toca a cada icono
const ICONOS = [
  'shopping_cart', 'work', 'home', 'star', 'event', 'settings', 'person', 'code', 'lightbulb', 'restaurant', 'directions_car', 'fitness_center', 'payments', 'medical_services', 'school', 'pet_page', 'favorite', 'build', 'call', 'list',
]
const ICON_COLORS = Object.fromEntries(ICONOS.map((i) => [i, `var(--icono-${i.replaceAll('_', '-')})`]))
const ICON_COLORS_SATURATED = Object.fromEntries(ICONOS.map((i) => [i, `var(--icono-fuerte-${i.replaceAll('_', '-')})`]))

export const ICON_COLOR_DEFAULT          = 'var(--icono-defecto)'
export const ICON_COLOR_SATURATED_DEFAULT = 'var(--icono-fuerte-defecto)'

export function getIconColor(iconName) {
  return ICON_COLORS[iconName] ?? ICON_COLOR_DEFAULT
}

export function getIconColorSaturated(iconName) {
  return ICON_COLORS_SATURATED[iconName] ?? ICON_COLOR_SATURATED_DEFAULT
}

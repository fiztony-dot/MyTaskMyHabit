// Fechas como texto AAAA-MM-DD. Las cuentas se hacen en UTC solo para que sean
// aritmética de calendario: nunca se convierte el día de una zona horaria a otra.

const MS_DIA = 86400000
const aMs = (f) => Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10))
const aTexto = (ms) => new Date(ms).toISOString().slice(0, 10)

export const sumarDias = (f, n) => aTexto(aMs(f) + n * MS_DIA)
export const diasEntre = (a, b) => Math.round((aMs(b) - aMs(a)) / MS_DIA)
/** 1 = lunes … 7 = domingo */
export const diaSemana = (f) => new Date(aMs(f)).getUTCDay() || 7
export const lunes = (f) => sumarDias(f, 1 - diaSemana(f))
export const inicioMes = (f) => `${f.slice(0, 7)}-01`
export const diasDelMes = (f) => new Date(Date.UTC(+f.slice(0, 4), +f.slice(5, 7), 0)).getUTCDate()
export const finMes = (f) => `${f.slice(0, 7)}-${String(diasDelMes(f)).padStart(2, '0')}`
export const sumarMeses = (f, n) => aTexto(Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1 + n, 1))
export const maxF = (a, b) => (a > b ? a : b)
export const minF = (a, b) => (a < b ? a : b)

export function rango(desde, hasta) {
  const dias = []
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) dias.push(d)
  return dias
}

/** El día local del navegador. */
export function hoyLocal(ahora = new Date()) {
  const dos = (n) => String(n).padStart(2, '0')
  return `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`
}

export const formatear = (f, opciones = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Date(aMs(f)).toLocaleDateString('es-ES', { ...opciones, timeZone: 'UTC' })

import { createContext, useContext, useLayoutEffect, useState } from 'react'
import { CLAVE_MODO, CLAVE_PALETA, leerTema } from '../lib/paletas'

const ThemeContext = createContext(null)

function aplicar({ paleta, oscuro }) {
  const raiz = document.documentElement
  raiz.setAttribute('data-theme', oscuro ? 'dark' : 'light')
  raiz.setAttribute('data-paleta', paleta)
  // La barra del navegador sigue al papel de la paleta, o al fondo oscuro
  const meta = document.querySelector('meta[name="theme-color"]')
  const papel = getComputedStyle(raiz).getPropertyValue('--rd-papel').trim()
  if (meta && papel && !papel.includes('var(')) meta.content = papel
}

export function ThemeProvider({ children }) {
  const [tema, setTema] = useState(() => leerTema({ getItem: (k) => window.localStorage.getItem(k) }))

  useLayoutEffect(() => {
    aplicar(tema)
    try {
      localStorage.setItem(CLAVE_PALETA, tema.paleta)
      localStorage.setItem(CLAVE_MODO, tema.oscuro ? 'dark' : 'light')
    } catch {}
  }, [tema])

  const setPaleta = (paleta) => setTema((t) => ({ ...t, paleta }))
  const setOscuro = (oscuro) => setTema((t) => ({ ...t, oscuro }))
  // Las barras de móvil siguen con un solo botón: cambia entre claro y oscuro
  const cyclePref = () => setTema((t) => ({ ...t, oscuro: !t.oscuro }))

  return (
    <ThemeContext.Provider value={{ ...tema, pref: tema.oscuro ? 'dark' : 'light', setPaleta, setOscuro, cyclePref }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider')
  return ctx
}

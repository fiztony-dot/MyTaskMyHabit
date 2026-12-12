import { createContext, useContext, useEffect, useState } from 'react'

const ThemeContext = createContext(null)
const STORAGE_KEY = 'mtmh_theme'

function getStoredPref() {
  try { return localStorage.getItem(STORAGE_KEY) || 'auto' } catch { return 'auto' }
}

function applyTheme(pref) {
  const root = document.documentElement
  if (pref === 'dark')       root.setAttribute('data-theme', 'dark')
  else if (pref === 'light') root.setAttribute('data-theme', 'light')
  else                       root.removeAttribute('data-theme')

  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    const dark = pref === 'dark' ||
      (pref === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    meta.content = dark ? '#1E2144' : '#6366f1'
  }
}

export function ThemeProvider({ children }) {
  const [pref, setPrefState] = useState(getStoredPref)

  useEffect(() => {
    applyTheme(pref)
    try { localStorage.setItem(STORAGE_KEY, pref) } catch {}
  }, [pref])

  useEffect(() => {
    if (pref !== 'auto') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = () => applyTheme('auto')
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [pref])

  function cyclePref() {
    setPrefState((p) => p === 'auto' ? 'light' : p === 'light' ? 'dark' : 'auto')
  }

  return (
    <ThemeContext.Provider value={{ pref, cyclePref }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider')
  return ctx
}

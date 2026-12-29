// La sesión de OurMoments dentro de la PWA: la de su web, con su propia clave
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, ApiError } from './api'
import { CLAVE_SESION } from './clave'

const AuthContext = createContext(null)

export function leerSesion() {
  try {
    const raw = localStorage.getItem(CLAVE_SESION)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function guardarSesion(session) {
  if (session) {
    localStorage.setItem(CLAVE_SESION, JSON.stringify(session))
  } else {
    localStorage.removeItem(CLAVE_SESION)
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(leerSesion)

  useEffect(() => {
    guardarSesion(session)
  }, [session])

  const login = useCallback(async (username, password) => {
    const data = await api.login(username, password)
    const next = {
      token: data.token,
      user: data.user,
      collections: data.collections || [],
      activeCollectionId: data.activeCollectionId,
      porElegir: (data.collections || []).length > 1
    }
    setSession(next)
    return next
  }, [])

  const activateCollection = useCallback(
    async (collectionId) => {
      if (!session) return
      const data = await api.activateCollection(session.token, collectionId)
      setSession((prev) => (prev ? { ...prev, token: data.token, activeCollectionId: data.collectionId, porElegir: false } : prev))
    },
    [session]
  )

  const logout = useCallback(() => {
    setSession(null)
  }, [])

  // Quedarse con la colección que ya estaba activa
  const elegida = useCallback(() => setSession((prev) => (prev ? { ...prev, porElegir: false } : prev)), [])

  // Un 401 en cualquier llamada a la API significa que el token ya no vale — se limpia la
  // sesión y la app vuelve sola a la pantalla de login, mismo criterio que la app Android.
  const callApi = useCallback(
    async (fn) => {
      try {
        return await fn(session?.token)
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setSession(null)
        }
        throw err
      }
    },
    [session]
  )

  const value = {
    session,
    isAuthenticated: Boolean(session?.token),
    login,
    logout,
    activateCollection,
    elegida,
    callApi
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

/** Lo mismo, pero hablando con otra colección: para ver una foto que no es de la activa. */
export function ConToken({ token, children }) {
  const base = useAuth()
  const callApi = useCallback(async (fn) => {
    try {
      return await fn(token)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) base.logout()
      throw err
    }
  }, [token, base.logout])
  return <AuthContext.Provider value={{ ...base, session: { ...base.session, token }, callApi }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return ctx
}

import { useRef } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import Spinner from './Spinner'

function ProtectedRoute({ children }) {
  const { isLoading, isAuthenticated } = useAuth()
  const { pathname, search, hash } = useLocation()
  // Se entra por un enlace: se recuerda para volver a él. Si se ha cerrado la sesión estando dentro, no
  const estuvoDentro = useRef(false)
  if (isLoading) return <Spinner />
  if (isAuthenticated) estuvoDentro.current = true
  else return <Navigate to="/login" replace state={estuvoDentro.current ? null : { from: { pathname, search, hash } }} />
  return children
}

export default ProtectedRoute

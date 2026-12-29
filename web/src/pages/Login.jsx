import logo from '../assets/logo-entrada.webp'
import { useEffect, useState } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import Spinner from '../components/Spinner'
import Icono from '../components/layout/Icono'
import { MODULOS } from '../components/layout/modulos'
import { NOMBRE_APP } from '../nombreApp'
import '../styles/auth.css'
import '../styles/marco.css'

export default function Login() {
  const { login, isLoading, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  // Si se entró con un enlace a un módulo, se respeta; si no, Inicio
  const destino = useLocation().state?.from ?? '/'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate(destino, { replace: true })
    }
  }, [isLoading, isAuthenticated, navigate, destino])

  if (isLoading) return <Spinner />
  if (isAuthenticated) return null

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await login(username, password)
    } catch (err) {
      setError(err.response?.data?.error || 'Error al iniciar sesión')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-wrapper entrada">
      <div className="entrada-caja">
        <div className="entrada-titulo">
          <img className="auth-logo" src={logo} alt="" width="96" height="96" />
          <h1>{NOMBRE_APP}</h1>
          <p>Tus tareas, viajes, hábitos y ejercicio en un solo sitio</p>
        </div>
        <ul className="entrada-modulos">
          {MODULOS.filter((m) => !m.privado && !m.soloEscritorio).map((m) => (
            <li key={m.clave}><Icono nombre={m.clave} tam={28} /><span>{m.nombre}</span></li>
          ))}
        </ul>
        <form onSubmit={handleSubmit}>
          <div className="auth-field">
            <label className="auth-label" htmlFor="entrada-usuario">Usuario</label>
            <input
              id="entrada-usuario"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoComplete="username"
              className="auth-input"
            />
          </div>
          <div className="auth-field">
            <label className="auth-label" htmlFor="entrada-contrasena">Contraseña</label>
            <input
              id="entrada-contrasena"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="auth-input"
            />
          </div>
          {error && <p className="auth-error">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="auth-btn"
          >
            {submitting ? 'Iniciando sesión...' : 'Iniciar sesión'}
          </button>
          <p className="auth-link-row">
            <Link to="/forgot-password" className="auth-link">¿Olvidaste tu contraseña?</Link>
          </p>
        </form>
      </div>
    </main>
  )
}

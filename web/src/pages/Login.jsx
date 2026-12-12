import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import Spinner from '../components/Spinner'
import '../styles/auth.css'

export default function Login() {
  const { login, isLoading, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate('/tareas', { replace: true })
    }
  }, [isLoading, isAuthenticated, navigate])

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
    <div className="auth-wrapper">
      <div className="auth-card">
        <h1 className="auth-title">MyTaskMyHabit</h1>
        <form onSubmit={handleSubmit}>
          <div className="auth-field">
            <label className="auth-label">Usuario</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoComplete="username"
              className="auth-input"
            />
          </div>
          <div className="auth-field">
            <label className="auth-label">Contraseña</label>
            <input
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
    </div>
  )
}

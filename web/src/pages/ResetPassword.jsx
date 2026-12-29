import { useEffect, useState } from 'react'
import logo from '../assets/logo-entrada.webp'
import { Link } from 'react-router-dom'
import { resetPassword } from '../api/auth'
import { NOMBRE_APP } from '../nombreApp'
import '../styles/auth.css'

export default function ResetPassword() {
  const [token,       setToken]       = useState('')
  const [nueva,       setNueva]       = useState('')
  const [confirmar,   setConfirmar]   = useState('')
  const [error,       setError]       = useState('')
  const [ok,          setOk]          = useState(false)
  const [submitting,  setSubmitting]  = useState(false)

  useEffect(() => {
    const hash = window.location.hash
    const match = hash.match(/[#&]token=([^&]+)/)
    if (match) setToken(decodeURIComponent(match[1]))
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    if (nueva.length < 10) {
      setError('La contraseña debe tener al menos 10 caracteres')
      return
    }
    if (nueva !== confirmar) {
      setError('Las contraseñas no coinciden')
      return
    }
    if (!token) {
      setError('Enlace no válido o caducado')
      return
    }

    setSubmitting(true)
    try {
      await resetPassword(token, nueva)
      setOk(true)
    } catch (err) {
      setError(err.response?.data?.error || 'Enlace no válido o caducado')
    } finally {
      setSubmitting(false)
    }
  }

  if (!token && !ok) {
    return (
      <div className="auth-wrapper">
        <div className="auth-card">
          <img className="auth-logo" src={logo} alt="" width="96" height="96" />
          <h1 className="auth-title">{NOMBRE_APP}</h1>
          <p className="auth-error">Enlace no válido o caducado.</p>
          <p className="auth-back"><Link to="/login" className="auth-link">← Iniciar sesión</Link></p>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <img className="auth-logo" src={logo} alt="" width="96" height="96" />
        <h1 className="auth-title">{NOMBRE_APP}</h1>
        <h2 className="auth-subtitle">Nueva contraseña</h2>

        {ok ? (
          <>
            <p className="auth-ok">Contraseña cambiada correctamente.</p>
            <p className="auth-back"><Link to="/login" className="auth-link">Iniciar sesión</Link></p>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="auth-field">
              <label className="auth-label">Nueva contraseña (mín. 10 caracteres)</label>
              <input
                type="password"
                value={nueva}
                onChange={(e) => setNueva(e.target.value)}
                required
                autoComplete="new-password"
                className="auth-input"
              />
            </div>
            <div className="auth-field">
              <label className="auth-label">Confirmar contraseña</label>
              <input
                type="password"
                value={confirmar}
                onChange={(e) => setConfirmar(e.target.value)}
                required
                autoComplete="new-password"
                className="auth-input"
              />
            </div>
            {error && <p className="auth-error">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="auth-btn"
            >
              {submitting ? 'Guardando...' : 'Cambiar contraseña'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

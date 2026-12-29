import { useState } from 'react'
import logo from '../assets/logo-entrada.webp'
import { Link } from 'react-router-dom'
import { forgotPassword } from '../api/auth'
import { NOMBRE_APP } from '../nombreApp'
import '../styles/auth.css'

export default function ForgotPassword() {
  const [usuario, setUsuario]       = useState('')
  const [enviado, setEnviado]       = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    try {
      await forgotPassword(usuario.trim())
    } catch {
      // silencioso: la respuesta siempre es idéntica
    } finally {
      setEnviado(true)
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <img className="auth-logo" src={logo} alt="" width="96" height="96" />
        <h1 className="auth-title">{NOMBRE_APP}</h1>
        <h2 className="auth-subtitle">Recuperar contraseña</h2>

        {enviado ? (
          <p className="auth-ok">
            Si el usuario existe, recibirás un correo con instrucciones.
          </p>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="auth-field">
              <label className="auth-label">Usuario</label>
              <input
                type="text"
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                required
                autoComplete="username"
                className="auth-input"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="auth-btn"
            >
              {submitting ? 'Enviando...' : 'Enviar instrucciones'}
            </button>
          </form>
        )}

        <p className="auth-back">
          <Link to="/login" className="auth-link">← Volver al inicio de sesión</Link>
        </p>
      </div>
    </div>
  )
}

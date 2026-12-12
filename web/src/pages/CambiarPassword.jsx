import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { changePassword } from '../api/auth'
import '../styles/auth.css'

export default function CambiarPassword() {
  const { logout, updateToken } = useAuth()
  const navigate = useNavigate()

  const [actual,      setActual]      = useState('')
  const [nueva,       setNueva]       = useState('')
  const [confirmar,   setConfirmar]   = useState('')
  const [error,       setError]       = useState('')
  const [ok,          setOk]          = useState(false)
  const [submitting,  setSubmitting]  = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    if (nueva.length < 10) {
      setError('La contraseña nueva debe tener al menos 10 caracteres')
      return
    }
    if (nueva !== confirmar) {
      setError('Las contraseñas nuevas no coinciden')
      return
    }
    if (nueva === actual) {
      setError('La contraseña nueva debe ser diferente a la actual')
      return
    }

    setSubmitting(true)
    try {
      const res = await changePassword(actual, nueva)
      if (res?.token && typeof updateToken === 'function') {
        updateToken(res.token)
      }
      setOk(true)
    } catch (err) {
      setError(err.response?.data?.error || 'Error al cambiar la contraseña')
    } finally {
      setSubmitting(false)
    }
  }

  if (ok) {
    return (
      <div className="auth-wrapper auth-wrapper--top">
        <div className="auth-card auth-card--wide">
          <h1 className="auth-title--left">Contraseña cambiada</h1>
          <p className="auth-ok">Tu contraseña se ha actualizado correctamente.</p>
          <button onClick={() => navigate(-1)} className="auth-btn" style={{ marginTop: '1.5rem' }}>
            Volver
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-wrapper auth-wrapper--top">
      <div className="auth-card auth-card--wide">
        <h1 className="auth-title--left">Cambiar contraseña</h1>
        <form onSubmit={handleSubmit}>
          <div className="auth-field">
            <label className="auth-label">Contraseña actual</label>
            <input
              type="password"
              value={actual}
              onChange={(e) => setActual(e.target.value)}
              required
              autoComplete="current-password"
              className="auth-input"
            />
          </div>
          <div className="auth-field">
            <label className="auth-label">Contraseña nueva (mín. 10 caracteres)</label>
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
            <label className="auth-label">Confirmar contraseña nueva</label>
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
          <div className="auth-btn-row">
            <button type="button" onClick={() => navigate(-1)} className="auth-btn-cancel">
              Cancelar
            </button>
            <button type="submit" disabled={submitting} className="auth-btn" style={{ flex: 1, marginTop: 0 }}>
              {submitting ? 'Guardando...' : 'Cambiar contraseña'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

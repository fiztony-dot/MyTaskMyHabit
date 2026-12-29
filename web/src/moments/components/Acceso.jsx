import { useState } from 'react'
import { useAuth } from '../sesion'

/** Se pide una vez, y de nuevo si la sesión caduca. La contraseña no se guarda. */
export default function Acceso() {
  const { login } = useAuth()
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState(null)
  const [entrando, setEntrando] = useState(false)

  async function entrar(e) {
    e.preventDefault()
    setError(null)
    setEntrando(true)
    try {
      await login(usuario.trim(), clave)
    } catch (err) {
      setError(err.status === 401 ? 'Usuario o contraseña incorrectos' : err.message)
      setEntrando(false)
    }
  }

  return (
    <div className="page-centered">
      <form className="card mm-acceso" onSubmit={entrar}>
        <h2>Entra en MyMoments</h2>
        <p>Con tu usuario y contraseña de OurMoments.</p>
        <label className="field">
          <span>Usuario</span>
          <input type="text" autoComplete="username" value={usuario} onChange={(e) => setUsuario(e.target.value)} required />
        </label>
        <label className="field">
          <span>Contraseña</span>
          <input type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} required />
        </label>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button type="submit" className="btn-primary" disabled={entrando || !usuario || !clave}>{entrando ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </div>
  )
}

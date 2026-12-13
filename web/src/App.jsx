import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import Login from './pages/Login'
import Tareas from './pages/Tareas'
import Categorias from './pages/Categorias'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import CambiarPassword from './pages/CambiarPassword'
import MyTravel from './pages/MyTravel'
import ProtectedRoute from './components/ProtectedRoute'

function RootRedirect() {
  let destino = '/tareas'
  try {
    const app = localStorage.getItem('mtmh_app')
    if (app === 'travel') destino = '/travel'
  } catch {}
  return <Navigate to={destino} replace />
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route
            path="/tareas"
            element={
              <ProtectedRoute>
                <Tareas />
              </ProtectedRoute>
            }
          />
          <Route
            path="/categorias"
            element={
              <ProtectedRoute>
                <Categorias />
              </ProtectedRoute>
            }
          />
          <Route
            path="/cambiar-password"
            element={
              <ProtectedRoute>
                <CambiarPassword />
              </ProtectedRoute>
            }
          />
          {/* MyTravel — rutas /travel (países) y /travel/ciudades */}
          <Route
            path="/travel"
            element={
              <ProtectedRoute>
                <MyTravel />
              </ProtectedRoute>
            }
          />
          <Route
            path="/travel/ciudades"
            element={
              <ProtectedRoute>
                <MyTravel />
              </ProtectedRoute>
            }
          />
          {/* Redirects de retrocompat */}
          <Route path="/travel/lista" element={<Navigate to="/travel" replace />} />
          <Route path="/lugares" element={<Navigate to="/travel" replace />} />
          <Route path="/" element={<ProtectedRoute><RootRedirect /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/tareas" replace />} />
        </Routes>
      </AuthProvider>
    </ThemeProvider>
  )
}

export default App

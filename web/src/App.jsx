import { Routes, Route, Navigate } from 'react-router-dom'
import AvisoSesion from './components/AvisoSesion'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import Login from './pages/Login'
import Tareas from './pages/Tareas'
import Categorias from './pages/Categorias'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import CambiarPassword from './pages/CambiarPassword'
import MyTravel from './pages/MyTravel'
import Habitos from './pages/Habitos'
import Ejercicio from './pages/Ejercicio'
import MyFood from './pages/MyFood'
import ProtectedRoute from './components/ProtectedRoute'

function RootRedirect() {
  let destino = '/tareas'
  try {
    const app = localStorage.getItem('mtmh_app')
    if (app === 'travel') destino = '/travel'
    if (app === 'habitos') destino = '/habitos'
    if (app === 'ejercicio') destino = '/ejercicio'
    if (app === 'myfood') destino = '/myfood'
  } catch {}
  return <Navigate to={destino} replace />
}

function App() {
  return (
    <ThemeProvider>
      <AvisoSesion />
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
          {/* MyTravel — página única */}
          <Route
            path="/travel"
            element={
              <ProtectedRoute>
                <MyTravel />
              </ProtectedRoute>
            }
          />
          {/* Hábitos — panel de solo lectura; /habitos/5 (dirección antigua) lleva a la pestaña del hábito */}
          <Route
            path="/habitos/:id?"
            element={
              <ProtectedRoute>
                <Habitos />
              </ProtectedRoute>
            }
          />
          {/* Ejercicio — panel de solo lectura; /ejercicio/sesion es la pantalla de una sesión (sin datos en la dirección) */}
          <Route
            path="/ejercicio/:vista?"
            element={
              <ProtectedRoute>
                <Ejercicio />
              </ProtectedRoute>
            }
          />
          {/* MyFood — solo su dueño; la propia página lo comprueba y el Worker lo exige */}
          <Route
            path="/myfood/:vista?"
            element={
              <ProtectedRoute>
                <MyFood />
              </ProtectedRoute>
            }
          />
          {/* Redirects de retrocompat */}
          <Route path="/travel/ciudades" element={<Navigate to="/travel" replace />} />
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

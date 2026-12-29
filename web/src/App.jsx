import { useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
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
import Inicio from './pages/Inicio'
import { NOMBRE_APP } from './nombreApp'
import ProtectedRoute from './components/ProtectedRoute'
import ModuloSeguro from './components/layout/ModuloSeguro'
import { esMovil, MODULOS, moduloDeRuta, rutaUltimoModulo } from './components/layout/modulos'

// La página de cada módulo del registro
const PAGINAS = { inicio: Inicio, tareas: Tareas, viajes: MyTravel, habitos: Habitos, ejercicio: Ejercicio, myfood: MyFood }

// key: sin ella React reutiliza el aislamiento (y su fallo) al cambiar de módulo
const enModulo = (clave, Pagina) => (
  <ProtectedRoute>
    <ModuloSeguro key={clave} modulo={clave}>
      <Pagina />
    </ModuloSeguro>
  </ProtectedRoute>
)

// En el escritorio se entra por Inicio; en el móvil, por el último módulo abierto
function RootRedirect() {
  return <Navigate to={esMovil() ? rutaUltimoModulo() : '/inicio'} replace />
}

/** La pestaña del navegador lleva el nombre del módulo abierto. */
function TituloPestana() {
  const { pathname } = useLocation()
  useEffect(() => { document.title = moduloDeRuta(pathname)?.nombre ?? NOMBRE_APP }, [pathname])
  return null
}

function App() {
  return (
    <ThemeProvider>
      <AvisoSesion />
      <TituloPestana />
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          {/* Módulos, desde su registro. Notas: /habitos/5 (dirección antigua) lleva a la pestaña del hábito;
              /ejercicio/sesion es la pantalla de una sesión (sin datos en la dirección); MyFood es solo de su
              dueño: la propia página lo comprueba y el Worker lo exige */}
          {MODULOS.map((m) => (
            <Route key={m.clave} path={m.patron ?? m.ruta} element={enModulo(m.clave, PAGINAS[m.clave])} />
          ))}
          <Route path="/categorias" element={enModulo('tareas', Categorias)} />
          <Route
            path="/cambiar-password"
            element={
              <ProtectedRoute>
                <CambiarPassword />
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

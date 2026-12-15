import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getCachedUser, watchSession } from './services/session';
import { startPhotoSync } from './services/photos';
import Layout from './components/Layout';
import Tambos from './pages/Tambos';
import Checklists from './pages/Checklists';
import Services from './pages/Services';
import TamboSettings from './pages/TamboSettings';
import ChecklistEditor from './pages/ChecklistEditor';
import Login from './pages/Login';
import UserManagement from './pages/UserManagement';
import ServicesHub from './pages/ServicesHub';
import UrgenciasHub from './pages/UrgenciasHub';
import ServiceWorkflow from './pages/ServiceWorkflow';
import UrgenciaWorkflow from './pages/UrgenciaWorkflow';
import TamboDetail from './pages/TamboDetail';
import Clients from './pages/Clients';
import ClientDetail from './pages/ClientDetail';

// Mantiene la sesión de Firebase Auth y la caché local sincronizadas (rol, bajas).
const SessionWatcher = () => {
  const navigate = useNavigate();
  useEffect(() => watchSession(() => navigate('/login', { replace: true })), [navigate]);
  useEffect(() => startPhotoSync(), []); // sube fotos tomadas sin señal cuando vuelve la conexión
  return null;
};

// La caché local solo decide qué pantalla mostrar (funciona offline).
// Quién puede leer/escribir qué lo deciden las reglas de Firestore con el token de Auth.
const ProtectedRoute = ({ children }) => {
  const user = getCachedUser();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
};

const AdminRoute = ({ children }) => {
  const user = getCachedUser();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (user.role !== 'admin') {
    return <Navigate to="/tambos" replace />;
  }

  return children;
};

function App() {
  return (
    <Router>
      <SessionWatcher />
      <Routes>
        <Route path="/login" element={<Login />} />

        <Route path="/" element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }>
          <Route index element={<Navigate to="/tambos" replace />} />
          <Route path="tambos" element={<Tambos />} />
          <Route path="tambos/:id" element={<TamboDetail />} />
          <Route path="tambos/:id/:tab" element={<TamboDetail />} />

          <Route path="clientes" element={<AdminRoute><Clients /></AdminRoute>} />
          <Route path="clientes/:id" element={<AdminRoute><ClientDetail /></AdminRoute>} />
          <Route path="clientes/:id/:tab" element={<AdminRoute><ClientDetail /></AdminRoute>} />

          <Route path="checklists" element={<Checklists />} />
          <Route path="checklists/edit/:id" element={<ChecklistEditor />} />

          <Route path="services" element={<Services />} />
          <Route path="services-hub" element={<ServicesHub />} />
          <Route path="service-flow/:serviceId" element={<ServiceWorkflow />} />
          <Route path="urgencias-hub" element={<UrgenciasHub />} />
          <Route path="urgencia-flow/:serviceId" element={<UrgenciaWorkflow />} />

          <Route path="settings" element={
            <AdminRoute>
              <UserManagement />
            </AdminRoute>
          } />
        </Route>
      </Routes>
    </Router>
  );
}

export default App;

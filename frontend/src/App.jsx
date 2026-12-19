import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from './context/AuthContext';
import { setTokenGetter } from './api/client';
import { getHomeRoute } from './utils/roles';
import { AuthShell, AppShell } from './components/Shells';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import Unauthorized from './pages/Unauthorized';
import Profile from './pages/donor/Profile';
import DonorHistory from './pages/donor/History';
import PassportView from './pages/donor/PassportView';
import CompleteProfile from './pages/donor/CompleteProfile';
import StaffDashboard from './pages/bloodbank/StaffDashboard';
import DonorSearch from './pages/bloodbank/DonorSearch';
import InventoryView from './pages/bloodbank/InventoryView';
import WastageView from './pages/bloodbank/WastageView';
import RequestsView from './pages/bloodbank/RequestsView';
import HospitalDashboard from './pages/hospital/HospitalDashboard';
import PatientPortal from './pages/hospital/PatientPortal';

export default function App() {
  const { token, isAuthenticated, user } = useAuth();

  useEffect(() => {
    setTokenGetter(() => token);
  }, [token]);

  const defaultRoute = isAuthenticated ? getHomeRoute(user?.role) : '/login';

  return (
    <Routes>
      {/* AuthShell Routes */}
      <Route
        path="/login"
        element={
          isAuthenticated ? (
            <Navigate to={defaultRoute} replace />
          ) : (
            <AuthShell>
              <Login />
            </AuthShell>
          )
        }
      />
      <Route
        path="/register"
        element={
          <AuthShell>
            <Register />
          </AuthShell>
        }
      />
      <Route
        path="/donor/complete-profile"
        element={
          <ProtectedRoute roles={['donor']}>
            <AuthShell>
              <CompleteProfile />
            </AuthShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/unauthorized"
        element={
          <AuthShell>
            <Unauthorized />
          </AuthShell>
        }
      />

      {/* Donor AppShell Routes */}
      <Route
        path="/donor/profile"
        element={
          <ProtectedRoute roles={['donor']}>
            <AppShell>
              <Profile />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/donor/history"
        element={
          <ProtectedRoute roles={['donor']}>
            <AppShell>
              <DonorHistory />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/donor/passport"
        element={
          <ProtectedRoute roles={['donor']}>
            <AppShell>
              <PassportView />
            </AppShell>
          </ProtectedRoute>
        }
      />

      {/* Blood Bank Staff AppShell Routes */}
      <Route
        path="/staff/dashboard"
        element={
          <ProtectedRoute roles={['blood_bank_staff']}>
            <AppShell>
              <StaffDashboard />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/staff/donors"
        element={
          <ProtectedRoute roles={['blood_bank_staff']}>
            <AppShell>
              <DonorSearch />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/staff/inventory"
        element={
          <ProtectedRoute roles={['blood_bank_staff']}>
            <AppShell>
              <InventoryView />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/staff/wastage"
        element={
          <ProtectedRoute roles={['blood_bank_staff']}>
            <AppShell>
              <WastageView />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/staff/requests"
        element={
          <ProtectedRoute roles={['blood_bank_staff']}>
            <AppShell>
              <RequestsView />
            </AppShell>
          </ProtectedRoute>
        }
      />

      {/* Hospital AppShell Routes */}
      <Route
        path="/hospital/dashboard"
        element={
          <ProtectedRoute roles={['hospital_admin']}>
            <AppShell>
              <HospitalDashboard />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hospital/patients"
        element={
          <ProtectedRoute roles={['hospital_admin']}>
            <AppShell>
              <PatientPortal />
            </AppShell>
          </ProtectedRoute>
        }
      />

      {/* Catch-all */}
      <Route path="/" element={<Navigate to={defaultRoute} replace />} />
      <Route path="*" element={<Navigate to={defaultRoute} replace />} />
    </Routes>
  );
}

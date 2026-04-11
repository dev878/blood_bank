import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from './context/AuthContext';
import { setTokenGetter } from './api/client';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import Profile from './pages/donor/Profile';
import DonorHistory from './pages/donor/History';
import DonorSearch from './pages/bloodbank/DonorSearch';
import StaffDashboard from './pages/bloodbank/StaffDashboard';
import InventoryView from './pages/bloodbank/InventoryView';
import WastageView from './pages/bloodbank/WastageView';
import RequestsView from './pages/bloodbank/RequestsView';
import HospitalDashboard from './pages/hospital/HospitalDashboard';
import PatientPortal from './pages/hospital/PatientPortal';
import PassportView from './pages/donor/PassportView';
import CompleteProfile from './pages/donor/CompleteProfile';
import Unauthorized from './pages/Unauthorized';

export default function App() {
  const { token, isAuthenticated, user } = useAuth();

  useEffect(() => {
    setTokenGetter(() => token);
  }, [token]);

  const getDefaultRoute = () => {
    if (!isAuthenticated) return '/login';
    const routes = {
      donor: '/donor/profile',
      blood_bank_staff: '/staff/dashboard',
      hospital_admin: '/hospital/dashboard',
    };
    return routes[user?.role] || '/login';
  };

  return (
    <div className="app-layout">
      <Navbar />
      <main className="main-content">
        <Routes>
          {/* Public */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Donor routes */}
          <Route path="/donor/profile" element={<ProtectedRoute roles={['donor']}><Profile /></ProtectedRoute>} />
          <Route path="/donor/history" element={<ProtectedRoute roles={['donor']}><DonorHistory /></ProtectedRoute>} />
          <Route path="/donor/passport" element={<ProtectedRoute roles={['donor']}><PassportView /></ProtectedRoute>} />
          <Route path="/donor/complete-profile" element={<ProtectedRoute roles={['donor']}><CompleteProfile /></ProtectedRoute>} />

          {/* Blood Bank Routes */}
          <Route path="/staff/dashboard" element={<ProtectedRoute roles={['blood_bank_staff']}><StaffDashboard /></ProtectedRoute>} />
          <Route path="/staff/donors" element={<ProtectedRoute roles={['blood_bank_staff']}><DonorSearch /></ProtectedRoute>} />
          <Route path="/staff/inventory" element={<ProtectedRoute roles={['blood_bank_staff']}><InventoryView /></ProtectedRoute>} />
          <Route path="/staff/wastage" element={<ProtectedRoute roles={['blood_bank_staff']}><WastageView /></ProtectedRoute>} />
          <Route path="/staff/requests" element={<ProtectedRoute roles={['blood_bank_staff']}><RequestsView /></ProtectedRoute>} />

          {/* Hospital Routes */}
          <Route path="/hospital/dashboard" element={<ProtectedRoute roles={['hospital_admin']}><HospitalDashboard /></ProtectedRoute>} />
          <Route path="/hospital/patients" element={<ProtectedRoute roles={['hospital_admin']}><PatientPortal /></ProtectedRoute>} />

          {/* Unauthorized */}
          <Route path="/unauthorized" element={<Unauthorized />} />

          {/* Catch-all */}
          <Route path="/" element={<Navigate to={getDefaultRoute()} replace />} />
          <Route path="*" element={<Navigate to={getDefaultRoute()} replace />} />
        </Routes>
      </main>
    </div>
  );
}

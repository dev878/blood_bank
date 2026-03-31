import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from './context/AuthContext';
import { setTokenGetter } from './api/client';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import Profile from './pages/donor/Profile';
import DonorSearch from './pages/bloodbank/DonorSearch';

export default function App() {
  const { token, isAuthenticated, user } = useAuth();

  // Wire token getter for API client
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
          <Route path="/donor/profile" element={
            <ProtectedRoute roles={['donor']}>
              <Profile />
            </ProtectedRoute>
          } />

          {/* Blood bank staff routes */}
          <Route path="/staff/dashboard" element={
            <ProtectedRoute roles={['blood_bank_staff']}>
              <DonorSearch />
            </ProtectedRoute>
          } />
          <Route path="/staff/donors" element={
            <ProtectedRoute roles={['blood_bank_staff']}>
              <DonorSearch />
            </ProtectedRoute>
          } />

          {/* Catch-all */}
          <Route path="/" element={<Navigate to={getDefaultRoute()} replace />} />
          <Route path="*" element={<Navigate to={getDefaultRoute()} replace />} />
        </Routes>
      </main>
    </div>
  );
}

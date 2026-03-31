import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, roles }) {
  const { isAuthenticated, user } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="main-content">
        <div className="alert alert-error">
          <span>⛔</span>
          <div>
            <strong>Access Denied</strong>
            <p>You don't have permission to view this page. Required role: {roles.join(' or ')}</p>
          </div>
        </div>
      </div>
    );
  }

  return children;
}

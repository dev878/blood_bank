import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  if (!isAuthenticated) return null;

  const roleLinks = {
    donor: [
      { to: '/donor/profile', label: 'My Profile' },
      { to: '/donor/history', label: 'History' },
      { to: '/donor/passport', label: 'Health Passport' },
    ],
    blood_bank_staff: [
      { to: '/staff/dashboard', label: 'Dashboard' },
      { to: '/staff/donors', label: 'Donors' },
      { to: '/staff/inventory', label: 'Inventory' },
      { to: '/staff/wastage', label: 'Expiry & Wastage' },
      { to: '/staff/requests', label: 'Requests' },
    ],
    hospital_admin: [
      { to: '/hospital/dashboard', label: 'Dashboard' },
      { to: '/hospital/patients', label: 'Medical Portal' }
    ],
  };

  const links = roleLinks[user?.role] || [];

  return (
    <nav className="navbar">
      <Link to="/" className="navbar-brand">
        <span className="brand-icon">🩸</span>
        BloodBridge
      </Link>

      <div className="navbar-links">
        {links.map((link) => (
          <Link key={link.to} to={link.to}>
            {link.label}
          </Link>
        ))}
      </div>

      <div className="navbar-user">
        <div className="user-info">
          <div className="user-name">{user?.full_name}</div>
          <div className="user-role">{user?.role?.replace(/_/g, ' ')}</div>
        </div>
        <button className="btn btn-sm btn-secondary" onClick={handleLogout}>
          Logout
        </button>
      </div>
    </nav>
  );
}

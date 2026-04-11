import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { login as loginAPI } from '../api/auth';
import { setTokenGetter } from '../api/client';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedRole, setSelectedRole] = useState('donor');
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const data = await loginAPI(email, password);
      login(data.user, data.token);
      setTokenGetter(() => data.token);

      // Redirect based on role
      const routes = {
        donor: '/donor/profile',
        blood_bank_staff: '/staff/dashboard',
        hospital_admin: '/hospital/dashboard',
      };
      navigate(routes[data.user.role] || '/');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const roles = [
    { key: 'donor', icon: '🩸', label: 'Donor', desc: 'Track donations & health passport' },
    { key: 'hospital_admin', icon: '🏥', label: 'Hospital', desc: 'Request blood for patients' },
    { key: 'blood_bank_staff', icon: '🏦', label: 'Blood Bank', desc: 'Manage inventory & fulfill requests' },
  ];

  const activeRole = roles.find(r => r.key === selectedRole);

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-header">
          <h1>Welcome Back</h1>
          <p>Sign in to your BloodBridge account</p>
        </div>

        {/* Role selector tabs */}
        <div style={{
          display: 'flex', gap: '0.5rem', marginBottom: '1.5rem',
          background: 'var(--surface-color)', borderRadius: '10px', padding: '4px',
          border: '1px solid var(--border-color)'
        }}>
          {roles.map(r => (
            <button
              key={r.key}
              type="button"
              onClick={() => setSelectedRole(r.key)}
              style={{
                flex: 1, padding: '0.6rem 0.25rem', border: 'none', borderRadius: '8px',
                cursor: 'pointer', fontWeight: 600, fontSize: '0.8rem',
                transition: 'all 0.2s ease',
                background: selectedRole === r.key ? 'var(--primary-color)' : 'transparent',
                color: selectedRole === r.key ? '#fff' : 'var(--text-secondary)',
              }}
            >
              <span style={{ display: 'block', fontSize: '1.2rem', marginBottom: '2px' }}>{r.icon}</span>
              {r.label}
            </button>
          ))}
        </div>

        {/* Role-specific info banner */}
        <div style={{
          padding: '0.75rem 1rem', marginBottom: '1.25rem', borderRadius: '8px',
          background: 'rgba(220, 38, 38, 0.06)', border: '1px solid rgba(220, 38, 38, 0.12)',
          fontSize: '13px', color: 'var(--text-secondary)', textAlign: 'center',
        }}>
          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{activeRole?.icon} {activeRole?.label} Portal</span>
          <br />
          {activeRole?.desc}
        </div>

        {error && (
          <div className="alert alert-error">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">
              {selectedRole === 'donor' ? 'Email or ABHA ID' : selectedRole === 'hospital_admin' ? 'Hospital Admin Email' : 'Staff Email'}
            </label>
            <input
              id="login-email"
              type={selectedRole === 'donor' ? 'text' : 'email'}
              className="form-input"
              placeholder={selectedRole === 'donor' ? 'donor@email.com or XX-XXXX-XXXX-XXXX' : selectedRole === 'hospital_admin' ? 'admin@hospital.com' : 'staff@bloodbank.com'}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              className="form-input"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-block btn-lg"
            disabled={loading}
          >
            {loading ? 'Signing in...' : `Sign In as ${activeRole?.label}`}
          </button>
        </form>

        <div className="auth-footer">
          Don't have an account? <Link to="/register">Register now</Link>
        </div>
      </div>
    </div>
  );
}

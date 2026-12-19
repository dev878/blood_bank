import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import * as authAPI from '../api/auth';
import { setTokenGetter } from '../api/client';
import { getHomeRoute } from '../utils/roles';
import AuthEditorialLayout from '../components/AuthEditorialLayout';
import Button from '../components/ui/Button';
import PasswordInput from '../components/ui/PasswordInput';
import { AlertBanner, FieldLabel, inputBaseClass } from '../components/ui/FormControls';

const ROLES = [
  {
    key: 'donor',
    label: 'Donor',
    placeholder: 'donor@email.com or XX-XXXX-XXXX-XXXX',
    identifierLabel: 'Email or ABHA ID',
    inputType: 'text',
  },
  {
    key: 'hospital_admin',
    label: 'Hospital',
    placeholder: 'admin@hospital.org',
    identifierLabel: 'Hospital Email',
    inputType: 'email',
  },
  {
    key: 'blood_bank_staff',
    label: 'Blood Bank',
    placeholder: 'staff@bloodbank.org',
    identifierLabel: 'Blood Bank Email',
    inputType: 'email',
  },
];

export default function Login() {
  const [selectedRole, setSelectedRole] = useState('donor');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState(null);

  const { login } = useAuth();
  const navigate = useNavigate();

  const activeRole = ROLES.find((r) => r.key === selectedRole) || ROLES[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await authAPI.login(identifier.trim(), password, selectedRole);
      setTokenGetter(() => data.token);
      login(data.user, data.token);
      navigate(getHomeRoute(data.user?.role));
    } catch (err) {
      setError(
        err.response?.data?.error ||
          'Invalid credentials or role mismatch. Verify your portal selection and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSandbox = async (roleKey) => {
    setError('');
    setDemoLoadingRole(roleKey);
    try {
      const data = await authAPI.demoLogin(roleKey);
      setTokenGetter(() => data.token);
      login(data.user, data.token);
      navigate(getHomeRoute(data.user?.role || roleKey));
    } catch (err) {
      setError(
        err.response?.data?.error ||
          'Unable to start sandbox session. Verify the backend server is running.'
      );
    } finally {
      setDemoLoadingRole(null);
    }
  };

  return (
    <AuthEditorialLayout activeRoleKey={selectedRole}>
      <div className="mb-7">
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75]">
          Portal Sign In
        </p>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-[#1C1D20] mt-1">
          Access your workspace
        </h2>
      </div>

      {/* Role Tabs — Hairline Pills */}
      <div
        role="tablist"
        aria-label="Portal role"
        className="flex flex-wrap items-center gap-2 mb-6"
      >
        {ROLES.map((r) => {
          const active = selectedRole === r.key;
          return (
            <button
              key={r.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSelectedRole(r.key);
                setError('');
              }}
              className={[
                'h-8 px-3.5 rounded-full border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                active
                  ? 'bg-[#1C1D20] text-white border-[#1C1D20]'
                  : 'bg-white text-[#475569] border-[#E5E5E5] hover:border-[#1C1D20] hover:text-[#1C1D20]',
              ].join(' ')}
            >
              {r.label}
            </button>
          );
        })}
      </div>

      {error && (
        <AlertBanner tone="error" className="mb-5">
          {error}
        </AlertBanner>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <FieldLabel htmlFor="login-identifier" required>
            {activeRole.identifierLabel}
          </FieldLabel>
          <input
            id="login-identifier"
            type={activeRole.inputType}
            className={inputBaseClass}
            placeholder={activeRole.placeholder}
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            autoComplete="username"
            required
          />
        </div>

        <div>
          <FieldLabel htmlFor="login-password" required>
            Password
          </FieldLabel>
          <PasswordInput
            id="login-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            autoComplete="current-password"
            required
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="md"
          fullWidth
          loading={loading}
          disabled={Boolean(demoLoadingRole)}
        >
          {loading ? 'Signing in...' : `Sign in as ${activeRole.label}`}
        </Button>
      </form>

      {/* Quiet Hairline Sandbox Footer */}
      <div className="mt-8 pt-5 border-t border-[#E5E5E5]">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B6E75]">
            SANDBOX ACCESS
          </span>
          <span className="font-mono text-[10px] text-[#6B6E75]">
            Pre-seeded clinical data
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ROLES.map((r) => {
            const busy = demoLoadingRole === r.key;
            const disabled = loading || (Boolean(demoLoadingRole) && !busy);
            return (
              <button
                key={r.key}
                type="button"
                disabled={disabled}
                onClick={() => handleDemoSandbox(r.key)}
                className="h-7 px-3 rounded-full border border-[#E5E5E5] bg-white text-[11px] font-mono text-[#475569] hover:border-[#1C1D20] hover:text-[#1C1D20] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {busy ? 'Loading...' : r.label}
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-6 text-xs text-[#6B6E75]">
        New to BloodBridge?{' '}
        <Link
          to="/register"
          className="font-medium text-[#1C1D20] underline underline-offset-4 hover:text-[#DC2626]"
        >
          Create an account
        </Link>
      </p>
    </AuthEditorialLayout>
  );
}

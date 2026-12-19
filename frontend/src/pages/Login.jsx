import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Droplet, Building2, FlaskConical, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import * as authAPI from '../api/auth';
import * as donorAPI from '../api/donor';
import * as hospitalAPI from '../api/hospital';
import { setTokenGetter } from '../api/client';
import { getHomeRoute, formatAbhaId } from '../utils/roles';
import BloodBridgeMark from '../components/BloodBridgeMark';
import Button from '../components/ui/Button';
import PasswordInput from '../components/ui/PasswordInput';
import { AlertBanner, FieldLabel, inputBaseClass } from '../components/ui/FormControls';

const ROLES = [
  {
    key: 'donor',
    label: 'Donor',
    icon: Droplet,
    placeholder: 'donor@email.com or XX-XXXX-XXXX-XXXX',
    identifierLabel: 'Email or ABHA ID',
    inputType: 'text',
  },
  {
    key: 'hospital_admin',
    label: 'Hospital',
    icon: Building2,
    placeholder: 'admin@hospital.org',
    identifierLabel: 'Hospital Email',
    inputType: 'email',
  },
  {
    key: 'blood_bank_staff',
    label: 'Blood Bank Staff',
    icon: FlaskConical,
    placeholder: 'staff@bloodbank.org',
    identifierLabel: 'Staff Email',
    inputType: 'email',
  },
];

function generateRandomDigits(length) {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += Math.floor(Math.random() * 10).toString();
  }
  return out;
}

function generateSandboxSecret() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `Bb!${crypto.randomUUID()}`;
  }
  return `Bb!${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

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
      const data = await authAPI.login(identifier.trim(), password);
      setTokenGetter(() => data.token);
      login(data.user, data.token);
      navigate(getHomeRoute(data.user?.role));
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid credentials. Please check and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSandbox = async (roleKey) => {
    setError('');
    setDemoLoadingRole(roleKey);
    const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const secret = generateSandboxSecret();

    try {
      if (roleKey === 'donor') {
        const abhaId = formatAbhaId(generateRandomDigits(14));
        const reg = await authAPI.register({
          email: `demo.donor.${suffix}@bloodbridge.demo`,
          password: secret,
          full_name: 'Demo Donor',
          role: 'donor',
          phone: '9876543210',
          abha_id: abhaId,
        });
        setTokenGetter(() => reg.token);
        login(reg.user, reg.token);
        try {
          await donorAPI.createDonor({
            full_name: 'Demo Donor',
            blood_type: 'O+',
            date_of_birth: '1996-05-14',
            gender: 'Male',
            phone: '9876543210',
            address: '124 Clinical Way, Bengaluru',
          });
        } catch {
          // Proceed even if donor profile creation already occurred
        }
        navigate('/donor/profile');
      } else if (roleKey === 'hospital_admin') {
        const reg = await authAPI.register({
          email: `demo.hospital.${suffix}@bloodbridge.demo`,
          password: secret,
          full_name: 'Dr. Demo Admin',
          role: 'hospital_admin',
          phone: '9876543211',
        });
        setTokenGetter(() => reg.token);
        login(reg.user, reg.token);
        try {
          await hospitalAPI.register({
            hospital_name: `City General Hospital (${suffix.slice(0, 4).toUpperCase()})`,
            registration_no: `HOSP-${suffix.toUpperCase()}`,
            address: '450 Medical Plaza',
            city: 'Bengaluru',
            state: 'Karnataka',
            zip_code: '560001',
          });
        } catch {
          // Hospital setup can also be completed in dashboard if needed
        }
        navigate('/hospital/dashboard');
      } else {
        const reg = await authAPI.register({
          email: `demo.staff.${suffix}@bloodbridge.demo`,
          password: secret,
          full_name: 'Demo Bank Staff',
          role: 'blood_bank_staff',
          phone: '9876543212',
          blood_bank_name: `Central Blood Bank (${suffix.slice(0, 4).toUpperCase()})`,
          blood_bank_address: '88 Lifesaver Avenue',
          license_number: `BNK-${suffix.toUpperCase()}`,
        });
        setTokenGetter(() => reg.token);
        login(reg.user, reg.token);
        try {
          await authAPI.updateBank({
            name: `Central Blood Bank (${suffix.slice(0, 4).toUpperCase()})`,
            address: '88 Lifesaver Avenue',
            phone: '9876543212',
            license_number: `BNK-${suffix.toUpperCase()}`,
          });
        } catch {
          // Bank may already be initialized by register
        }
        navigate('/staff/dashboard');
      }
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
    <div className="w-full max-w-[440px]">
      {/* Brand Header */}
      <div className="flex flex-col items-center text-center mb-5">
        <div className="flex items-center gap-2.5 mb-2">
          <BloodBridgeMark className="h-8 w-8" />
          <span className="text-xl font-bold tracking-tight text-[#0F172A]">
            BloodBridge
          </span>
        </div>
        <h1 className="text-lg font-semibold text-[#0F172A]">
          Sign in to your clinical portal
        </h1>
        <p className="text-xs text-[#64748B] mt-0.5">
          Coordinated blood inventory, donor safety &amp; hospital dispatch
        </p>
      </div>

      {/* Main Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[var(--shadow-card)] p-5 sm:p-6">
        {/* Role Tabs */}
        <div
          role="tablist"
          aria-label="Portal role"
          className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] mb-4"
        >
          {ROLES.map((r) => {
            const Icon = r.icon;
            const active = selectedRole === r.key;
            return (
              <button
                key={r.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedRole(r.key)}
                className={[
                  'flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-white text-[#DC2626] shadow-xs border border-[#E2E8F0]'
                    : 'text-[#475569] hover:text-[#0F172A]',
                ].join(' ')}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{r.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <AlertBanner tone="error" className="mb-4">
            {error}
          </AlertBanner>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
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

        {/* One-Click Demo Sandbox */}
        <div className="mt-4 pt-4 border-t border-[#E2E8F0]">
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              <Sparkles className="h-3 w-3 text-[#DC2626]" />
              One-Click Demo Sandbox
            </span>
            <span className="text-[11px] text-[#64748B]">Instant scoped session</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Button
              variant="secondary"
              size="xs"
              loading={demoLoadingRole === 'donor'}
              disabled={loading || (Boolean(demoLoadingRole) && demoLoadingRole !== 'donor')}
              onClick={() => handleDemoSandbox('donor')}
            >
              Demo Donor
            </Button>
            <Button
              variant="secondary"
              size="xs"
              loading={demoLoadingRole === 'hospital_admin'}
              disabled={
                loading ||
                (Boolean(demoLoadingRole) && demoLoadingRole !== 'hospital_admin')
              }
              onClick={() => handleDemoSandbox('hospital_admin')}
            >
              Demo Hospital
            </Button>
            <Button
              variant="secondary"
              size="xs"
              loading={demoLoadingRole === 'blood_bank_staff'}
              disabled={
                loading ||
                (Boolean(demoLoadingRole) && demoLoadingRole !== 'blood_bank_staff')
              }
              onClick={() => handleDemoSandbox('blood_bank_staff')}
            >
              Demo Blood Bank
            </Button>
          </div>
        </div>
      </div>

      <p className="mt-4 text-center text-xs text-[#64748B]">
        New to BloodBridge?{' '}
        <Link
          to="/register"
          className="font-semibold text-[#DC2626] hover:text-[#B91C1C] underline-offset-2 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}

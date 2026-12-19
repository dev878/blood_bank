import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import * as authAPI from '../api/auth';
import * as donorAPI from '../api/donor';
import * as hospitalAPI from '../api/hospital';
import { setTokenGetter } from '../api/client';
import { BLOOD_TYPES, formatAbhaId } from '../utils/roles';
import { getTodayIsoLocal } from '../utils/date';
import AuthEditorialLayout from '../components/AuthEditorialLayout';
import Button from '../components/ui/Button';
import PasswordInput from '../components/ui/PasswordInput';
import {
  AlertBanner,
  FieldLabel,
  inputBaseClass,
  selectBaseClass,
  textareaBaseClass,
} from '../components/ui/FormControls';

const ROLE_OPTIONS = [
  { key: 'donor', label: 'Donor', step2Title: 'Donor Profile' },
  { key: 'hospital_admin', label: 'Hospital', step2Title: 'Hospital Details' },
  { key: 'blood_bank_staff', label: 'Blood Bank', step2Title: 'Blood Bank Details' },
];

export default function Register() {
  const [step, setStep] = useState(1);
  const [role, setRole] = useState('donor');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { register: authRegister, refreshUser } = useAuth();
  const navigate = useNavigate();

  // Step 1: Account fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [abhaId, setAbhaId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Step 2: Donor fields
  const [bloodType, setBloodType] = useState('');
  const [gender, setGender] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [donorAddress, setDonorAddress] = useState('');

  // Step 2: Hospital fields
  const [hospitalName, setHospitalName] = useState('');
  const [registrationNo, setRegistrationNo] = useState('');
  const [hospitalAddress, setHospitalAddress] = useState('');
  const [hospitalCity, setHospitalCity] = useState('');
  const [hospitalState, setHospitalState] = useState('');
  const [hospitalZip, setHospitalZip] = useState('');

  // Step 2: Blood Bank fields
  const [bankName, setBankName] = useState('');
  const [bankAddress, setBankAddress] = useState('');
  const [bankPhone, setBankPhone] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');

  const activeRole = ROLE_OPTIONS.find((r) => r.key === role) || ROLE_OPTIONS[0];
  const todayIso = getTodayIsoLocal();

  const handleStep1 = async (e) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        email: email.trim(),
        password,
        full_name: fullName.trim(),
        role,
        phone: phone.trim() || undefined,
      };
      if (role === 'donor' && abhaId.trim()) {
        payload.abha_id = abhaId.trim();
      }

      const data = await authAPI.register(payload);
      setTokenGetter(() => data.token);
      authRegister(data.user, data.token);
      setStep(2);
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed. Please verify your details.');
    } finally {
      setLoading(false);
    }
  };

  const handleStep2Donor = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await donorAPI.createDonor({
        full_name: fullName.trim(),
        blood_type: bloodType,
        date_of_birth: dateOfBirth,
        phone: phone.trim() || undefined,
        gender,
        address: donorAddress.trim() || undefined,
      });
      navigate('/donor/hub');
    } catch (err) {
      if (err.response?.status === 409) {
        navigate('/donor/hub');
      } else {
        setError(err.response?.data?.error || 'Failed to save donor profile.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleStep2Hospital = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await hospitalAPI.register({
        hospital_name: hospitalName.trim(),
        registration_no: registrationNo.trim() || undefined,
        address: hospitalAddress.trim(),
        city: hospitalCity.trim(),
        state: hospitalState.trim(),
        zip_code: hospitalZip.trim() || undefined,
      });
      navigate('/hospital/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Hospital setup failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleStep2Staff = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await authAPI.updateBank({
        name: bankName.trim(),
        address: bankAddress.trim(),
        phone: bankPhone.trim() || phone.trim() || undefined,
        license_number: licenseNumber.trim() || undefined,
      });
      await refreshUser();
      navigate('/staff/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Blood bank setup failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthEditorialLayout
      activeRoleKey={role}
      headline="Register your clinical workspace."
      subhead="Create verified credentials for donor screening, hospital blood requests, or regional blood bank operations."
    >
      <div className="mb-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75]">
          {step === 1 ? 'Step 01 / Account' : `Step 02 / ${activeRole.step2Title}`}
        </p>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-[#1C1D20] mt-1">
          {step === 1 ? 'Create an account' : activeRole.step2Title}
        </h2>
      </div>

      {/* Hairline Stepper */}
      <div className="flex items-center gap-3 pb-5 mb-5 border-b border-[#E5E5E5]">
        <div className="flex items-center gap-2">
          <span
            className={[
              'h-5 w-5 rounded-full font-mono text-[10px] font-medium flex items-center justify-center tabular-nums',
              step > 1
                ? 'bg-[#059669] text-white'
                : 'bg-[#1C1D20] text-white',
            ].join(' ')}
          >
            {step > 1 ? <Check className="h-3 w-3" /> : '01'}
          </span>
          <span className="font-mono text-[11px] text-[#1C1D20]">Account</span>
        </div>
        <div className="flex-1 h-px bg-[#E5E5E5]" />
        <div className="flex items-center gap-2">
          <span
            className={[
              'h-5 w-5 rounded-full font-mono text-[10px] font-medium flex items-center justify-center tabular-nums',
              step === 2
                ? 'bg-[#1C1D20] text-white'
                : 'bg-[#F3F4F6] text-[#6B6E75] border border-[#E5E5E5]',
            ].join(' ')}
          >
            02
          </span>
          <span
            className={[
              'font-mono text-[11px]',
              step === 2 ? 'text-[#1C1D20]' : 'text-[#6B6E75]',
            ].join(' ')}
          >
            {activeRole.step2Title}
          </span>
        </div>
      </div>

      {error && (
        <AlertBanner tone="error" className="mb-4">
          {error}
        </AlertBanner>
      )}

      {step === 1 ? (
        <form onSubmit={handleStep1} className="space-y-4">
          {/* Role Tabs */}
          <div
            role="tablist"
            aria-label="Account role"
            className="flex flex-wrap items-center gap-2"
          >
            {ROLE_OPTIONS.map((r) => {
              const active = role === r.key;
              return (
                <button
                  key={r.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRole(r.key)}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel htmlFor="reg-name" required>
                {role === 'donor'
                  ? 'Full Name'
                  : role === 'hospital_admin'
                    ? 'Administrator Name'
                    : 'Staff Full Name'}
              </FieldLabel>
              <input
                id="reg-name"
                type="text"
                className={inputBaseClass}
                placeholder="Dr. Ananya Rao"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div>
              <FieldLabel htmlFor="reg-phone">Phone Number</FieldLabel>
              <input
                id="reg-phone"
                type="tel"
                className={inputBaseClass}
                placeholder="+91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="reg-email" required>
              {role === 'donor' ? 'Email Address' : 'Official Email Address'}
            </FieldLabel>
            <input
              id="reg-email"
              type="email"
              className={inputBaseClass}
              placeholder={
                role === 'donor'
                  ? 'donor@example.com'
                  : role === 'hospital_admin'
                    ? 'admin@hospital.org'
                    : 'staff@bloodbank.org'
              }
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          {role === 'donor' && (
            <div>
              <FieldLabel htmlFor="reg-abha" required>
                ABHA Health ID
              </FieldLabel>
              <input
                id="reg-abha"
                type="text"
                className={`${inputBaseClass} font-mono`}
                placeholder="XX-XXXX-XXXX-XXXX"
                value={abhaId}
                onChange={(e) => setAbhaId(formatAbhaId(e.target.value))}
                maxLength={17}
                required
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel htmlFor="reg-password" required>
                Password
              </FieldLabel>
              <PasswordInput
                id="reg-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 characters"
                autoComplete="new-password"
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="reg-confirm" required>
                Confirm Password
              </FieldLabel>
              <PasswordInput
                id="reg-confirm"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                autoComplete="new-password"
                required
              />
            </div>
          </div>

          <Button type="submit" variant="primary" fullWidth loading={loading}>
            {loading ? 'Creating account...' : `Continue as ${activeRole.label}`}
          </Button>
        </form>
      ) : (
        <>
          {role === 'donor' && (
            <form onSubmit={handleStep2Donor} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <FieldLabel htmlFor="reg-blood" required>
                    Blood Type
                  </FieldLabel>
                  <select
                    id="reg-blood"
                    className={selectBaseClass}
                    value={bloodType}
                    onChange={(e) => setBloodType(e.target.value)}
                    required
                  >
                    <option value="">Select blood type</option>
                    {BLOOD_TYPES.map((bt) => (
                      <option key={bt} value={bt}>
                        {bt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FieldLabel htmlFor="reg-gender" required>
                    Gender
                  </FieldLabel>
                  <select
                    id="reg-gender"
                    className={selectBaseClass}
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    required
                  >
                    <option value="">Select gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="reg-dob" required>
                  Date of Birth
                </FieldLabel>
                <input
                  id="reg-dob"
                  type="date"
                  className={inputBaseClass}
                  value={dateOfBirth}
                  max={todayIso}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  required
                />
              </div>

              <div>
                <FieldLabel htmlFor="reg-donor-addr">Residential Address</FieldLabel>
                <textarea
                  id="reg-donor-addr"
                  rows={2}
                  className={textareaBaseClass}
                  placeholder="Street, city, postal code"
                  value={donorAddress}
                  onChange={(e) => setDonorAddress(e.target.value)}
                />
              </div>

              <Button type="submit" variant="primary" fullWidth loading={loading}>
                {loading ? 'Saving profile...' : 'Complete Donor Registration'}
              </Button>
            </form>
          )}

          {role === 'hospital_admin' && (
            <form onSubmit={handleStep2Hospital} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <FieldLabel htmlFor="reg-hosp-name" required>
                    Hospital / Clinic Name
                  </FieldLabel>
                  <input
                    id="reg-hosp-name"
                    type="text"
                    className={inputBaseClass}
                    placeholder="City General Hospital"
                    value={hospitalName}
                    onChange={(e) => setHospitalName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="reg-hosp-no">
                    Registration No.
                  </FieldLabel>
                  <input
                    id="reg-hosp-no"
                    type="text"
                    className={`${inputBaseClass} font-mono`}
                    placeholder="HOSP-2026-001"
                    value={registrationNo}
                    onChange={(e) => setRegistrationNo(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="reg-hosp-addr" required>
                  Facility Address
                </FieldLabel>
                <textarea
                  id="reg-hosp-addr"
                  rows={2}
                  className={textareaBaseClass}
                  placeholder="123 Medical Avenue"
                  value={hospitalAddress}
                  onChange={(e) => setHospitalAddress(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <FieldLabel htmlFor="reg-hosp-city" required>
                    City
                  </FieldLabel>
                  <input
                    id="reg-hosp-city"
                    type="text"
                    className={inputBaseClass}
                    placeholder="City"
                    value={hospitalCity}
                    onChange={(e) => setHospitalCity(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="reg-hosp-state" required>
                    State
                  </FieldLabel>
                  <input
                    id="reg-hosp-state"
                    type="text"
                    className={inputBaseClass}
                    placeholder="State"
                    value={hospitalState}
                    onChange={(e) => setHospitalState(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="reg-hosp-zip">Postal Code</FieldLabel>
                  <input
                    id="reg-hosp-zip"
                    type="text"
                    className={`${inputBaseClass} font-mono`}
                    placeholder="560001"
                    value={hospitalZip}
                    onChange={(e) => setHospitalZip(e.target.value)}
                  />
                </div>
              </div>

              <Button type="submit" variant="primary" fullWidth loading={loading}>
                {loading ? 'Setting up hospital...' : 'Complete Hospital Registration'}
              </Button>
            </form>
          )}

          {role === 'blood_bank_staff' && (
            <form onSubmit={handleStep2Staff} className="space-y-4">
              <div>
                <FieldLabel htmlFor="reg-bank-name" required>
                  Blood Bank Name
                </FieldLabel>
                <input
                  id="reg-bank-name"
                  type="text"
                  className={inputBaseClass}
                  placeholder="Central Regional Blood Bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <FieldLabel htmlFor="reg-bank-license" required>
                    License Number
                  </FieldLabel>
                  <input
                    id="reg-bank-license"
                    type="text"
                    className={`${inputBaseClass} font-mono`}
                    placeholder="BNK-2026-0042"
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="reg-bank-phone">Facility Phone</FieldLabel>
                  <input
                    id="reg-bank-phone"
                    type="tel"
                    className={inputBaseClass}
                    placeholder="Contact number"
                    value={bankPhone}
                    onChange={(e) => setBankPhone(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="reg-bank-addr" required>
                  Facility Address
                </FieldLabel>
                <textarea
                  id="reg-bank-addr"
                  rows={2}
                  className={textareaBaseClass}
                  placeholder="Full street address of the blood bank"
                  value={bankAddress}
                  onChange={(e) => setBankAddress(e.target.value)}
                  required
                />
              </div>

              <Button type="submit" variant="primary" fullWidth loading={loading}>
                {loading ? 'Setting up blood bank...' : 'Complete Blood Bank Setup'}
              </Button>
            </form>
          )}
        </>
      )}

      <p className="mt-6 text-xs text-[#6B6E75]">
        Already registered?{' '}
        <Link
          to="/login"
          className="font-medium text-[#1C1D20] underline underline-offset-4 hover:text-[#DC2626]"
        >
          Sign in
        </Link>
      </p>
    </AuthEditorialLayout>
  );
}

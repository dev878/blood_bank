import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { register as registerAPI } from '../api/auth';
import { createDonor } from '../api/donor';
import * as hospitalAPI from '../api/hospital';
import api from '../api/client';
import { setTokenGetter } from '../api/client';

export default function Register() {
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, token } = useAuth();
  const navigate = useNavigate();

  // Step 1 fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [abhaId, setAbhaId] = useState('');

  // Role selector
  const [role, setRole] = useState('donor');

  const formatAbhaId = (value) => {
    const digits = value.replace(/\D/g, '');
    let formatted = '';
    if (digits.length > 0) formatted += digits.substring(0, 2);
    if (digits.length > 2) formatted += '-' + digits.substring(2, 6);
    if (digits.length > 6) formatted += '-' + digits.substring(6, 10);
    if (digits.length > 10) formatted += '-' + digits.substring(10, 14);
    return formatted;
  };

  const handleAbhaChange = (e) => {
    setAbhaId(formatAbhaId(e.target.value));
  };

  // Donor Step 2 fields
  const [bloodType, setBloodType] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [donorAddress, setDonorAddress] = useState('');

  // Hospital Step 2 fields
  const [hospitalName, setHospitalName] = useState('');
  const [hospitalAddress, setHospitalAddress] = useState('');
  const [hospitalCity, setHospitalCity] = useState('');
  const [hospitalState, setHospitalState] = useState('');
  const [hospitalZip, setHospitalZip] = useState('');
  const [registrationNo, setRegistrationNo] = useState('');

  // Blood Bank Staff Step 2 fields
  const [bankName, setBankName] = useState('');
  const [bankAddress, setBankAddress] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');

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
      // Send fullName and phone to ensure backend validation passes
      const data = await registerAPI(email, password, role, fullName, phone, role === 'donor' ? abhaId : undefined);

      login(data.user, data.token);
      setTokenGetter(() => data.token);
      setStep(2);
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleStep2Donor = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await createDonor({
        full_name: fullName,
        blood_type: bloodType,
        date_of_birth: dateOfBirth,
        phone,
        gender,
        address: donorAddress,
      });
      navigate('/donor/profile');
    } catch (err) {
      if (err.response?.status === 409) {
        // Donor profile already exists, redirect gracefully
        navigate('/donor/profile');
      } else {
        setError(err.response?.data?.error || 'Profile creation failed.');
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
        hospital_name: hospitalName,
        address: hospitalAddress,
        city: hospitalCity,
        state: hospitalState,
        zip_code: hospitalZip,
        registration_no: registrationNo,
      });
      navigate('/hospital/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Hospital registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleStep2Staff = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await api.patch('/auth/update-bank', {
        name: bankName,
        address: bankAddress,
        license_number: licenseNumber,
      });
      navigate('/staff/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Blood bank setup failed.');
    } finally {
      setLoading(false);
    }
  };

  const bloodTypes = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

  const roleLabels = {
    donor: { title: 'Complete your donor profile', stepLabel: 'Donor Profile' },
    hospital_admin: { title: 'Set up your hospital profile', stepLabel: 'Hospital Details' },
    blood_bank_staff: { title: 'Set up your blood bank', stepLabel: 'Bank Details' },
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-header">
          <h1>Create Account</h1>
          <p>{step === 1 ? 'Join the BloodBridge network' : roleLabels[role]?.title}</p>
        </div>

        {/* Step indicator */}
        <div className="step-indicator">
          <div className={`step ${step === 1 ? 'active' : 'completed'}`}>
            <span className="step-dot">{step > 1 ? '✓' : '1'}</span>
            <span className="step-label">Account</span>
          </div>
          <div className="step-line"></div>
          <div className={`step ${step === 2 ? 'active' : ''}`}>
            <span className="step-dot">2</span>
            <span className="step-label">{roleLabels[role]?.stepLabel || 'Profile'}</span>
          </div>
        </div>

        {error && (
          <div className="alert alert-error">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleStep1}>
            {/* Role tabs at the top */}
            <div style={{
              display: 'flex', gap: '0.5rem', marginBottom: '1.5rem',
              background: 'var(--surface-color)', borderRadius: '10px', padding: '4px',
              border: '1px solid var(--border-color)'
            }}>
              {[
                { key: 'donor', icon: '🩸', label: 'Donor' },
                { key: 'hospital_admin', icon: '🏥', label: 'Hospital' },
                { key: 'blood_bank_staff', icon: '🏦', label: 'Staff' },
              ].map(r => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setRole(r.key)}
                  style={{
                    flex: 1, padding: '0.6rem 0.25rem', border: 'none', borderRadius: '8px',
                    cursor: 'pointer', fontWeight: 600, fontSize: '0.8rem',
                    transition: 'all 0.2s ease',
                    background: role === r.key ? 'var(--primary-color)' : 'transparent',
                    color: role === r.key ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  <span style={{ display: 'block', fontSize: '1.2rem', marginBottom: '2px' }}>{r.icon}</span>
                  {r.label}
                </button>
              ))}
            </div>

            {/* Role context banner */}
            <div style={{
              padding: '0.65rem 1rem', marginBottom: '1.25rem', borderRadius: '8px',
              background: role === 'donor' ? 'rgba(220, 38, 38, 0.06)' : role === 'hospital_admin' ? 'rgba(59, 130, 246, 0.08)' : 'rgba(16, 185, 129, 0.08)',
              border: `1px solid ${role === 'donor' ? 'rgba(220, 38, 38, 0.12)' : role === 'hospital_admin' ? 'rgba(59, 130, 246, 0.15)' : 'rgba(16, 185, 129, 0.15)'}`,
              fontSize: '13px', color: 'var(--text-secondary)', textAlign: 'center',
            }}>
              {role === 'donor' && '🩸 Register as a blood donor — save lives with every donation'}
              {role === 'hospital_admin' && '🏥 Register your hospital — request blood for patients in need'}
              {role === 'blood_bank_staff' && '🏦 Register as blood bank staff — manage inventory & supply'}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-name">
                {role === 'donor' ? 'Full Name' : role === 'hospital_admin' ? 'Admin Full Name' : 'Staff Full Name'}
              </label>
              <input id="reg-name" type="text" className="form-input"
                placeholder={role === 'donor' ? 'Your full name' : role === 'hospital_admin' ? 'Hospital administrator name' : 'Staff member name'}
                value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="reg-email">
                {role === 'donor' ? 'Email' : role === 'hospital_admin' ? 'Official Email' : 'Staff Email'}
              </label>
              <input id="reg-email" type="email" className="form-input"
                placeholder={role === 'donor' ? 'donor@email.com' : role === 'hospital_admin' ? 'admin@hospital.org' : 'staff@bloodbank.org'}
                value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="reg-phone">
                {role === 'donor' ? 'Phone' : role === 'hospital_admin' ? 'Hospital Contact Number' : 'Staff Contact Number'}
              </label>
              <input id="reg-phone" type="tel" className="form-input"
                placeholder={role === 'donor' ? 'Your phone number' : role === 'hospital_admin' ? 'Hospital reception number' : 'Blood bank contact number'}
                value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>

            {role === 'donor' && (
              <div className="form-group">
                <label className="form-label" htmlFor="reg-abha">ABHA Health ID</label>
                <input id="reg-abha" type="text" className="form-input"
                  placeholder="XX-XXXX-XXXX-XXXX"
                  value={abhaId} onChange={handleAbhaChange} maxLength="17" required />
              </div>
            )}

            {/* Hospital-specific field */}
            {role === 'hospital_admin' && (
              <div className="form-group">
                <label className="form-label" htmlFor="reg-hosp-no">Hospital Registration Number</label>
                <input id="reg-hosp-no" type="text" className="form-input"
                  placeholder="e.g. HOSP-2026-XXXX"
                  value={registrationNo} onChange={(e) => setRegistrationNo(e.target.value)} required />
              </div>
            )}

            {/* Blood Bank Staff-specific field */}
            {role === 'blood_bank_staff' && (
              <div className="form-group">
                <label className="form-label" htmlFor="reg-bank-id">Blood Bank License / ID</label>
                <input id="reg-bank-id" type="text" className="form-input"
                  placeholder="e.g. BNK-2026-XXXX"
                  value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} required />
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="reg-password">Password</label>
                <input id="reg-password" type="password" className="form-input" placeholder="Min 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="reg-confirm">Confirm Password</label>
                <input id="reg-confirm" type="password" className="form-input" placeholder="Confirm password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading}>
              {loading ? 'Creating Account...' : `Continue as ${role === 'donor' ? 'Donor' : role === 'hospital_admin' ? 'Hospital' : 'Blood Bank Staff'} →`}
            </button>
          </form>
        ) : (
          <>
            {/* ===== DONOR Step 2 ===== */}
            {role === 'donor' && (
              <form onSubmit={handleStep2Donor}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-blood">Blood Type</label>
                  <select id="reg-blood" className="form-select" value={bloodType} onChange={(e) => setBloodType(e.target.value)} required>
                    <option value="">Select blood type</option>
                    {bloodTypes.map((bt) => (
                      <option key={bt} value={bt}>{bt}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-gender">Gender</label>
                  <select id="reg-gender" className="form-select" value={gender} onChange={(e) => setGender(e.target.value)} required>
                    <option value="">Select gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-dob">Date of Birth</label>
                  <input id="reg-dob" type="date" className="form-input" value={dateOfBirth} max={new Date().toISOString().split("T")[0]} onChange={(e) => setDateOfBirth(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-address">Address</label>
                  <textarea id="reg-address" className="form-textarea" placeholder="Your address" value={donorAddress} onChange={(e) => setDonorAddress(e.target.value)} rows="3"></textarea>
                </div>
                <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading}>
                  {loading ? 'Saving Profile...' : 'Complete Registration'}
                </button>
              </form>
            )}

            {/* ===== HOSPITAL Step 2 ===== */}
            {role === 'hospital_admin' && (
              <form onSubmit={handleStep2Hospital}>
                <div className="form-group">
                  <label className="form-label">Hospital / Clinic Name</label>
                  <input className="form-input" placeholder="e.g. City General Hospital" value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Official Registration No. (Optional)</label>
                  <input className="form-input" placeholder="e.g. HOSP-9921-XX" value={registrationNo} onChange={(e) => setRegistrationNo(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Full Address</label>
                  <textarea className="form-textarea" placeholder="123 Medical Drive..." rows="2" value={hospitalAddress} onChange={(e) => setHospitalAddress(e.target.value)} required></textarea>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">City</label>
                    <input className="form-input" placeholder="City" value={hospitalCity} onChange={(e) => setHospitalCity(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">State</label>
                    <input className="form-input" placeholder="State/Region" value={hospitalState} onChange={(e) => setHospitalState(e.target.value)} required />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Zip Code</label>
                  <input className="form-input" placeholder="Zip/Postal Code" value={hospitalZip} onChange={(e) => setHospitalZip(e.target.value)} />
                </div>
                <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading}>
                  {loading ? 'Setting Up Hospital...' : 'Complete Hospital Registration'}
                </button>
              </form>
            )}

            {/* ===== BLOOD BANK STAFF Step 2 ===== */}
            {role === 'blood_bank_staff' && (
              <form onSubmit={handleStep2Staff}>
                <div className="form-group">
                  <label className="form-label">Blood Bank Name</label>
                  <input className="form-input" placeholder="e.g. Central Blood Bank" value={bankName} onChange={(e) => setBankName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Blood Bank Address</label>
                  <textarea className="form-textarea" placeholder="Full address of the blood bank..." rows="2" value={bankAddress} onChange={(e) => setBankAddress(e.target.value)} required></textarea>
                </div>
                <div className="form-group">
                  <label className="form-label">License Number (Optional)</label>
                  <input className="form-input" placeholder="e.g. BNK-2026-XXXX" value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} />
                </div>
                <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading}>
                  {loading ? 'Setting Up Blood Bank...' : 'Complete Blood Bank Setup'}
                </button>
              </form>
            )}
          </>
        )}

        <div className="auth-footer">
          Already have an account? <Link to="/login">Sign in</Link>
        </div>
      </div>
    </div>
  );
}

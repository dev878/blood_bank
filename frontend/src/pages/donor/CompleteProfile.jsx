import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import * as donorAPI from '../../api/donor';
import BloodBridgeMark from '../../components/BloodBridgeMark';
import Button from '../../components/ui/Button';
import {
  AlertBanner,
  FieldLabel,
  inputBaseClass,
  selectBaseClass,
  textareaBaseClass,
} from '../../components/ui/FormControls';

const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export default function CompleteProfile() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [bloodType, setBloodType] = useState('');
  const [gender, setGender] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const todayIso = new Date().toISOString().split('T')[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await donorAPI.createDonor({
        full_name: user?.full_name || undefined,
        phone: user?.phone || undefined,
        blood_type: bloodType,
        date_of_birth: dateOfBirth,
        gender,
        address: address.trim() || undefined,
      });
      navigate('/donor/profile');
    } catch (err) {
      if (err.response?.status === 409) {
        navigate('/donor/profile');
      } else {
        setError(err.response?.data?.error || 'Profile creation failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-[480px]">
      <div className="flex flex-col items-center text-center mb-5">
        <div className="flex items-center gap-2.5 mb-2">
          <BloodBridgeMark className="h-8 w-8" />
          <span className="text-xl font-bold tracking-tight text-[#0F172A]">
            BloodBridge
          </span>
        </div>
        <h1 className="text-lg font-semibold text-[#0F172A]">
          Complete Your Donor Profile
        </h1>
        <p className="text-xs text-[#64748B] mt-0.5">
          Add your clinical donor details to activate eligibility &amp; health passport
        </p>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[var(--shadow-card)] p-5 sm:p-6">
        {error && (
          <AlertBanner tone="error" className="mb-4">
            {error}
          </AlertBanner>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel htmlFor="cp-blood" required>
                Blood Type
              </FieldLabel>
              <select
                id="cp-blood"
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
              <FieldLabel htmlFor="cp-gender" required>
                Gender
              </FieldLabel>
              <select
                id="cp-gender"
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
            <FieldLabel htmlFor="cp-dob" required>
              Date of Birth
            </FieldLabel>
            <input
              id="cp-dob"
              type="date"
              className={inputBaseClass}
              value={dateOfBirth}
              max={todayIso}
              onChange={(e) => setDateOfBirth(e.target.value)}
              required
            />
          </div>

          <div>
            <FieldLabel htmlFor="cp-address">Residential Address</FieldLabel>
            <textarea
              id="cp-address"
              rows={3}
              className={textareaBaseClass}
              placeholder="Street, city, postal code"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>

          <Button type="submit" variant="primary" fullWidth loading={loading}>
            {loading ? 'Saving profile...' : 'Save Donor Profile'}
          </Button>
        </form>
      </div>
    </div>
  );
}

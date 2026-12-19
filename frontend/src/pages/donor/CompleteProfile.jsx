import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import * as donorAPI from '../../api/donor';
import { BLOOD_TYPES } from '../../utils/roles';
import { getTodayIsoLocal } from '../../utils/date';
import AuthEditorialLayout from '../../components/AuthEditorialLayout';
import Button from '../../components/ui/Button';
import {
  AlertBanner,
  FieldLabel,
  inputBaseClass,
  selectBaseClass,
  textareaBaseClass,
} from '../../components/ui/FormControls';

export default function CompleteProfile() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [bloodType, setBloodType] = useState('');
  const [gender, setGender] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const todayIso = getTodayIsoLocal();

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
      navigate('/donor/hub');
    } catch (err) {
      if (err.response?.status === 409) {
        navigate('/donor/hub');
      } else {
        setError(err.response?.data?.error || 'Profile creation failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthEditorialLayout
      activeRoleKey="donor"
      headline="Complete your donor clinical record."
      subhead="Add your blood group, date of birth, and contact details to unlock eligibility screening and your digital QR card."
    >
      <div className="mb-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75]">
          Donor Onboarding
        </p>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-[#1C1D20] mt-1">
          Clinical profile setup
        </h2>
      </div>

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
    </AuthEditorialLayout>
  );
}

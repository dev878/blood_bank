import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as donorAPI from '../../api/donor';

export default function CompleteProfile() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [bloodType, setBloodType] = useState('');
  const [gender, setGender] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [address, setAddress] = useState('');

  const bloodTypes = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await donorAPI.createDonor({
        blood_type: bloodType,
        date_of_birth: dateOfBirth,
        gender,
        address,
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
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-header">
          <h1>Complete Your Donor Profile</h1>
          <p>Fill in the details below to finish setting up your account.</p>
        </div>

        {error && (
          <div className="alert alert-error">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="cp-blood">Blood Type</label>
            <select id="cp-blood" className="form-select" value={bloodType} onChange={(e) => setBloodType(e.target.value)} required>
              <option value="">Select blood type</option>
              {bloodTypes.map((bt) => (
                <option key={bt} value={bt}>{bt}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="cp-gender">Gender</label>
            <select id="cp-gender" className="form-select" value={gender} onChange={(e) => setGender(e.target.value)} required>
              <option value="">Select gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
              <option value="Prefer not to say">Prefer not to say</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="cp-dob">Date of Birth</label>
            <input id="cp-dob" type="date" className="form-input" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="cp-address">Address</label>
            <textarea id="cp-address" className="form-textarea" placeholder="Your address" value={address} onChange={(e) => setAddress(e.target.value)} rows="3"></textarea>
          </div>
          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading}>
            {loading ? 'Saving Profile...' : 'Complete Registration'}
          </button>
        </form>
      </div>
    </div>
  );
}

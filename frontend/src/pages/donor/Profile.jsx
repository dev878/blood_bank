import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import * as donorAPI from '../../api/donor';
import { useAuth } from '../../context/AuthContext';

export default function Profile() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [donor, setDonor] = useState(null);
  const [eligibility, setEligibility] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [profileMissing, setProfileMissing] = useState(false);

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      const data = await donorAPI.getMyProfile();
      setDonor(data.donor);

      // Fetch eligibility
      try {
        const eligRes = await donorAPI.checkEligibility(data.donor.id);
        setEligibility(eligRes);
      } catch (e) {
        // Eligibility check may fail if not yet eligible
      }
    } catch (err) {
      if (err.response?.status === 404) {
        setProfileMissing(true);
      } else {
        setError(err.response?.data?.error || 'Failed to load profile.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="loading-container">
        <div className="spinner"></div>
        <span>Loading profile...</span>
      </div>
    );
  }

  if (profileMissing) {
    return (
      <div className="auth-container">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <div className="auth-header">
            <h1>Complete Your Profile</h1>
            <p>Your account was created, but your donor profile is not set up yet.</p>
          </div>
          <button className="btn btn-primary btn-block btn-lg" onClick={() => navigate('/donor/complete-profile')}>
            Complete Profile Now →
          </button>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="main-content">
        <div className="alert alert-error"><span>⚠️</span><span>{error}</span></div>
      </div>
    );
  }

  if (!donor) return null;

  const statusBadge = {
    eligible: 'badge-success',
    pending_review: 'badge-warning',
    deferred: 'badge-danger',
    inactive: 'badge-neutral',
  };

  return (
    <div>
      <div className="profile-header">
        <div className="profile-avatar">
          {user?.full_name?.charAt(0)?.toUpperCase() || 'D'}
        </div>
        <div className="profile-info">
          <h2>{donor.full_name}</h2>
          <p>{donor.email}</p>
          <span className={`badge ${statusBadge[donor.status] || 'badge-neutral'}`}>
            {donor.status?.replace(/_/g, ' ')}
          </span>
        </div>
      </div>

      <div className="profile-grid">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Personal Information</h3>
          </div>
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Blood Type</span>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-primary)' }}>{donor.blood_type}</div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Gender</span>
              <div style={{ fontWeight: 600 }}>{donor.gender || 'Not specified'}</div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Min. Hemoglobin for Donation</span>
              <div style={{ fontWeight: 600, color: 'var(--color-primary)' }}>
                ≥ {donor.gender?.toLowerCase() === 'male' ? '13.0' : '12.5'} g/dL
              </div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Date of Birth</span>
              <div>{new Date(donor.date_of_birth).toLocaleDateString()}</div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Phone</span>
              <div>{donor.phone || 'Not provided'}</div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Address</span>
              <div>{donor.address || 'Not provided'}</div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Donation Status</h3>
          </div>
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <div className="stat-card" style={{ border: 'none', padding: '0.75rem 0' }}>
              <div className="stat-value" style={{ color: 'var(--color-primary)' }}>{donor.total_donations || 0}</div>
              <div className="stat-label">Total Donations</div>
            </div>
            {eligibility && (
              <>
                <div>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Eligibility</span>
                  <div>
                    <span className={`badge ${eligibility.eligible ? 'badge-success' : 'badge-warning'}`}>
                      {eligibility.eligible ? '✓ Eligible to donate' : `${eligibility.daysRemaining} days remaining`}
                    </span>
                  </div>
                </div>
                {eligibility.nextEligibleDate && (
                  <div>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Next Eligible Date</span>
                    <div>{new Date(eligibility.nextEligibleDate).toLocaleDateString()}</div>
                  </div>
                )}
              </>
            )}
            {donor.last_donation_date && (
              <div>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Last Donation</span>
                <div>{new Date(donor.last_donation_date).toLocaleDateString()}</div>
              </div>
            )}
          </div>
        </div>

        {donor.status === 'deferred' && (
          <div className="card" style={{ borderColor: 'rgba(239, 68, 68, 0.3)' }}>
            <div className="card-header">
              <h3 className="card-title" style={{ color: 'var(--color-danger)' }}>⚠️ Deferral Notice</h3>
            </div>
            <p style={{ color: 'var(--text-secondary)' }}>
              Your donation eligibility has been deferred by blood bank staff.
            </p>
            {donor.deferral_reason && (
              <p style={{ marginTop: '0.5rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                Reason: {donor.deferral_reason}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

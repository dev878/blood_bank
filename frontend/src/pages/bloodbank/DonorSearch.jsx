import { useState, useEffect } from 'react';
import * as donorAPI from '../../api/donor';
import api from '../../api/client';

export default function DonorSearch() {
  const [donors, setDonors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [bloodFilter, setBloodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedDonor, setSelectedDonor] = useState(null);
  const [eligibility, setEligibility] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [deferralReason, setDeferralReason] = useState('');
  const [staffNotes, setStaffNotes] = useState('');
  const [rating, setRating] = useState(0);

  useEffect(() => {
    fetchDonors();
  }, [search, bloodFilter, statusFilter]);

  const fetchDonors = async () => {
    try {
      const params = {};
      if (search) params.search = search;
      if (bloodFilter) params.blood_type = bloodFilter;
      if (statusFilter) params.status = statusFilter;

      const res = await donorAPI.listDonors(params);
      setDonors(res.donors);
    } catch (err) {
      console.error('Failed to fetch donors:', err);
    } finally {
      setLoading(false);
    }
  };

  const selectDonor = async (donor) => {
    setSelectedDonor(donor);
    setStaffNotes(donor.staff_notes || '');
    setDeferralReason('');
    setRating(donor.staff_rating || 0);
    try {
      const data = await donorAPI.checkEligibility(donor.id);
      setEligibility(data);
    } catch {
      setEligibility(null);
    }
  };

  const handleApprove = async () => {
    setActionLoading(true);
    try {
      await donorAPI.approve(selectedDonor.id);
      await fetchDonors();
      setSelectedDonor(null);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to approve');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDefer = async () => {
    if (!deferralReason.trim()) {
      alert('Deferral reason is required.');
      return;
    }
    setActionLoading(true);
    try {
      await donorAPI.defer(selectedDonor.id, { deferral_reason: deferralReason });
      await fetchDonors();
      setSelectedDonor(null);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to defer');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveNotes = async () => {
    try {
      await donorAPI.updateNotes(selectedDonor.id, { staff_notes: staffNotes });
      await fetchDonors();
    } catch (err) {
      alert('Failed to save notes');
    }
  };

  const handleRate = async (rateVal) => {
    setRating(rateVal);
    try {
      await api.patch(`/donors/${selectedDonor.id}/rating`, { rating: rateVal });
      await fetchDonors();
    } catch (err) {
      alert('Failed to rate donor');
    }
  };

  const bloodTypes = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  const statusBadge = {
    eligible: 'badge-success',
    pending_review: 'badge-warning',
    deferred: 'badge-danger',
    inactive: 'badge-neutral',
  };

  return (
    <div>
      <div className="page-header">
        <h1>Donor Management</h1>
        <p>Search, review, and manage donor eligibility</p>
      </div>

      <div className="search-bar">
        <input
          type="text"
          className="form-input"
          placeholder="Search by name or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="form-select" value={bloodFilter} onChange={(e) => setBloodFilter(e.target.value)}>
          <option value="">All Blood Types</option>
          {bloodTypes.map((bt) => <option key={bt} value={bt}>{bt}</option>)}
        </select>
        <select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="pending_review">Pending Review</option>
          <option value="eligible">Eligible</option>
          <option value="deferred">Deferred</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: selectedDonor ? '1fr 400px' : '1fr', gap: '1.5rem' }}>
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Blood Type</th>
                <th>Status</th>
                <th>Donations</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6"><div className="loading-container"><div className="spinner"></div></div></td></tr>
              ) : donors.length === 0 ? (
                <tr><td colSpan="6"><div className="empty-state"><p>No donors found</p></div></td></tr>
              ) : (
                donors.map((donor) => (
                  <tr key={donor.id}>
                    <td style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{donor.full_name}</td>
                    <td>{donor.email}</td>
                    <td><span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{donor.blood_type}</span></td>
                    <td><span className={`badge ${statusBadge[donor.status]}`}>{donor.status?.replace(/_/g, ' ')}</span></td>
                    <td>
                      <div>{donor.total_donations || 0}</div>
                      {donor.staff_rating && <div style={{ fontSize: '12px', color: '#eab308' }}>{'★'.repeat(donor.staff_rating)}</div>}
                    </td>
                    <td>
                      <button className="btn btn-sm btn-secondary" onClick={() => selectDonor(donor)}>
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {selectedDonor && (
          <div className="card" style={{ alignSelf: 'start', position: 'sticky', top: '80px' }}>
            <div className="card-header">
              <h3 className="card-title">{selectedDonor.full_name}</h3>
              <button className="btn btn-sm btn-secondary" onClick={() => setSelectedDonor(null)}>✕</button>
            </div>

            <div style={{ display: 'grid', gap: '0.75rem', marginBottom: '1rem' }}>
              <div>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Blood Type</span>
                <div style={{ fontWeight: 700, color: 'var(--color-primary)', fontSize: '1.25rem' }}>{selectedDonor.blood_type}</div>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Status</span>
                <div><span className={`badge ${statusBadge[selectedDonor.status]}`}>{selectedDonor.status?.replace(/_/g, ' ')}</span></div>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Rating</span>
                <div style={{ display: 'flex', gap: '4px', cursor: 'pointer', fontSize: '1.25rem' }}>
                  {[1, 2, 3, 4, 5].map(star => (
                    <span 
                      key={star} 
                      onClick={() => handleRate(star)}
                      style={{ color: star <= rating ? '#eab308' : '#e5e7eb' }}
                    >
                      ★
                    </span>
                  ))}
                </div>
              </div>
              {eligibility && (
                <div>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>Eligibility</span>
                  <div><span className={`badge ${eligibility.eligible ? 'badge-success' : 'badge-warning'}`}>
                    {eligibility.eligible ? '✓ Eligible' : eligibility.reason === 'deferred' ? 'Deferred' : `${eligibility.daysRemaining} days`}
                  </span></div>
                </div>
              )}
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
              {selectedDonor.status !== 'eligible' && (
                <button className="btn btn-sm btn-success" onClick={handleApprove} disabled={actionLoading}>
                  Approve
                </button>
              )}
              {selectedDonor.status !== 'deferred' && (
                <button className="btn btn-sm btn-danger" onClick={handleDefer} disabled={actionLoading || !deferralReason.trim()}>
                  Defer
                </button>
              )}
            </div>

            {selectedDonor.status !== 'deferred' && (
              <div className="form-group">
                <label className="form-label">Deferral Reason (required to defer)</label>
                <input type="text" className="form-input" placeholder="Reason for deferral..." value={deferralReason} onChange={(e) => setDeferralReason(e.target.value)} />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Staff Notes (internal only)</label>
              <textarea className="form-textarea" value={staffNotes} onChange={(e) => setStaffNotes(e.target.value)} placeholder="Internal notes not visible to donor..." rows="3"></textarea>
              <button className="btn btn-sm btn-secondary" style={{ marginTop: '0.5rem' }} onClick={handleSaveNotes}>
                Save Notes
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

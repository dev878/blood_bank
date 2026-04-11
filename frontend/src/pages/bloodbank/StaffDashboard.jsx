import { useState, useEffect } from 'react';
import * as donorAPI from '../../api/donor';
import * as donationAPI from '../../api/donation';
import * as inventoryAPI from '../../api/inventory';

export default function StaffDashboard() {
  const [availability, setAvailability] = useState([]);
  const [recentDonations, setRecentDonations] = useState([]);
  const [donors, setDonors] = useState([]);
  const [loading, setLoading] = useState(true);

  // Record donation modal state
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [donorId, setDonorId] = useState('');
  const [donationUnits, setDonationUnits] = useState('1');
  const [donationType, setDonationType] = useState('voluntary');
  const [hemoglobin, setHemoglobin] = useState('');
  const [notes, setNotes] = useState('');
  const [recordLoading, setRecordLoading] = useState(false);
  const [recordError, setRecordError] = useState('');

  useEffect(() => {
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    try {
      const [avail, donations] = await Promise.allSettled([
        inventoryAPI.getAvailability(),
        donationAPI.list({ limit: 10 }),
      ]);
      if (avail.status === 'fulfilled') setAvailability(avail.value.availability || []);
      if (donations.status === 'fulfilled') setRecentDonations(donations.value.donations || []);
    } catch (err) {
      console.error('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenRecordModal = async () => {
    setShowRecordModal(true);
    try {
      // Force destroying browser cache with a timestamp
      const res = await donorAPI.listDonors({ _t: Date.now() });
      const fullList = res.donors || [];
      // Only show eligible donors
      setDonors(fullList.filter(d => d.status === 'eligible'));
    } catch (err) {
      alert('Failed to load eligible donors. Check network connection.');
      setDonors([]);
    }
  };

  const handleRecordDonation = async (e) => {
    e.preventDefault();
    setRecordError('');
    setRecordLoading(true);

    try {
      await donationAPI.record({
        donor_id: parseInt(donorId),
        units: parseFloat(donationUnits),
        donation_type: donationType,
        hemoglobin_reading: hemoglobin ? parseFloat(hemoglobin) : null,
        staff_notes: notes || null,
      });

      setShowRecordModal(false);
      setDonorId('');
      setHemoglobin('');
      setNotes('');
      fetchDashboard();
    } catch (err) {
      setRecordError(err.response?.data?.error || 'Failed to record donation.');
    } finally {
      setRecordLoading(false);
    }
  };

  const totalUnits = availability.reduce((sum, a) => sum + parseFloat(a.units_available || 0), 0);
  const expiringSoon = availability.reduce((sum, a) => sum + parseInt(a.expiring_soon || 0), 0);

  if (loading) {
    return <div className="loading-container"><div className="spinner"></div><span>Loading dashboard...</span></div>;
  }

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1>Blood Bank Dashboard</h1>
          <p>Inventory overview, donations, and staff operations</p>
        </div>
        <button className="btn btn-primary" onClick={handleOpenRecordModal}>
          + Record Donation
        </button>
      </div>

      {/* Stats */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-value" style={{ color: 'var(--color-primary)' }}>{totalUnits}</div>
          <div className="stat-label">Total Units Available</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: 'var(--color-info)' }}>{availability.length}</div>
          <div className="stat-label">Blood Types in Stock</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: expiringSoon > 0 ? 'var(--color-warning)' : 'var(--color-success)' }}>{expiringSoon}</div>
          <div className="stat-label">Expiring in 7 Days</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: 'var(--color-success)' }}>{donors.length}</div>
          <div className="stat-label">Eligible Donors</div>
        </div>
      </div>

      {/* Inventory by Blood Type */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '2rem' }}>
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Inventory by Blood Type</h3>
          </div>
          {availability.length === 0 ? (
            <div className="empty-state"><p>No inventory data</p></div>
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr><th>Blood Type</th><th>Available</th><th>Reserved</th><th>Expiring Soon</th></tr>
                </thead>
                <tbody>
                  {availability.map((a) => (
                    <tr key={a.blood_type}>
                      <td style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{a.blood_type}</td>
                      <td>{parseFloat(a.units_available).toFixed(0)}</td>
                      <td>{parseFloat(a.units_reserved).toFixed(0)}</td>
                      <td>
                        <span className={`badge ${parseInt(a.expiring_soon) > 0 ? 'badge-warning' : 'badge-success'}`}>
                          {a.expiring_soon}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Recent Donations</h3>
          </div>
          {recentDonations.length === 0 ? (
            <div className="empty-state"><p>No donations recorded yet</p></div>
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr><th>Donor</th><th>Type</th><th>Units</th><th>Date</th></tr>
                </thead>
                <tbody>
                  {recentDonations.map((d) => (
                    <tr key={d.id}>
                      <td style={{ fontWeight: 500 }}>{d.donor_name}</td>
                      <td><span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{d.blood_type}</span></td>
                      <td>{d.units}</td>
                      <td>{new Date(d.donation_date).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Record Donation Modal */}
      {showRecordModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
        }}>
          <div className="card" style={{ width: '480px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="card-header">
              <h3 className="card-title">Record Donation</h3>
              <button className="btn btn-sm btn-secondary" onClick={() => setShowRecordModal(false)}>✕</button>
            </div>

            {recordError && <div className="alert alert-error"><span>⚠️</span><span>{recordError}</span></div>}

            <form onSubmit={handleRecordDonation}>
              <div className="form-group">
                <label className="form-label">Donor</label>
                <select className="form-select" value={donorId} onChange={(e) => setDonorId(e.target.value)} required>
                  <option value="">Select eligible donor</option>
                  {donors.map((d) => (
                    <option key={d.id} value={d.id}>{d.full_name} ({d.blood_type}) — {d.gender || 'Gender N/A'}</option>
                  ))}
                </select>
              </div>
              {donorId && (() => {
                const selectedDonor = donors.find(d => String(d.id) === String(donorId));
                const isMale = selectedDonor?.gender?.toLowerCase() === 'male';
                const minHb = isMale ? 13.0 : 12.5;
                return (
                  <div style={{
                    padding: '0.75rem 1rem', marginBottom: '1rem', borderRadius: '8px',
                    background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.2)',
                    fontSize: '13px', color: 'var(--text-secondary)'
                  }}>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {selectedDonor?.full_name}
                    </strong> — Gender: <strong>{selectedDonor?.gender || 'Unknown'}</strong>
                    <br />
                    Minimum Hemoglobin Required: <strong style={{ color: 'var(--primary-color)' }}>≥ {minHb} g/dL</strong>
                    <span style={{ color: 'var(--text-muted)', marginLeft: '4px' }}>
                      ({isMale ? 'Male threshold' : 'Female/Other threshold'})
                    </span>
                  </div>
                );
              })()}
              <div className="form-group">
                <label className="form-label">Units</label>
                <input type="number" className="form-input" value={donationUnits} onChange={(e) => setDonationUnits(e.target.value)} min="0.5" max="2" step="0.5" required />
              </div>
              <div className="form-group">
                <label className="form-label">Donation Type</label>
                <select className="form-select" value={donationType} onChange={(e) => setDonationType(e.target.value)}>
                  <option value="voluntary">Voluntary</option>
                  <option value="replacement">Replacement</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Hemoglobin Reading (g/dL)</label>
                <input type="number" className="form-input" value={hemoglobin} onChange={(e) => setHemoglobin(e.target.value)} step="0.1" min="7" max="20" placeholder={(() => {
                  const sel = donors.find(d => String(d.id) === String(donorId));
                  const isMale = sel?.gender?.toLowerCase() === 'male';
                  return isMale ? 'Min 13.0 for Male' : 'Min 12.5 for Female/Other';
                })()} />
              </div>
              <div className="form-group">
                <label className="form-label">Staff Notes</label>
                <textarea className="form-textarea" value={notes} onChange={(e) => setNotes(e.target.value)} rows="2" placeholder="Any notes about this donation..." />
              </div>
              <button type="submit" className="btn btn-primary btn-block" disabled={recordLoading}>
                {recordLoading ? 'Recording...' : 'Record Donation'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

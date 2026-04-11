import { useState, useEffect } from 'react';
import * as donationAPI from '../../api/donation';

export default function DonorHistory() {
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    try {
      const { data } = await donationAPI.list({});
      setDonations(data.donations || []);
    } catch (err) {
      console.error('Failed to fetch history:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="loading-container"><div className="spinner"></div><span>Loading history...</span></div>;
  }

  return (
    <div>
      <div className="page-header">
        <h1>Donation History</h1>
        <p>Your complete donation timeline</p>
      </div>

      {donations.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-icon">🩸</div>
            <h3>No donations yet</h3>
            <p>Your donation history will appear here after your first donation.</p>
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {donations.map((d, i) => (
            <div key={d.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
              <div style={{
                width: 48, height: 48, borderRadius: '50%',
                background: 'linear-gradient(135deg, var(--color-primary), #ef4444)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'white', fontWeight: 700, fontSize: '1rem', flexShrink: 0
              }}>
                #{donations.length - i}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                  {new Date(d.donation_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                </div>
                <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  {d.units} unit(s) · {d.donation_type} · {d.blood_type}
                </div>
              </div>
              {d.hemoglobin_reading && (
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Hemoglobin</div>
                  <div style={{ fontWeight: 700, color: 'var(--color-success)' }}>{d.hemoglobin_reading} g/dL</div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

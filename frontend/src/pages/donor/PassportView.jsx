import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import * as donorAPI from '../../api/donor';

const PassportView = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPassport = async () => {
      try {
        const res = await donorAPI.getHealthPassport(user.donor_id || user.id);
        setData(res.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    if (user?.id) fetchPassport();
  }, [user]);

  if (loading) return <div>Loading Health Passport...</div>;
  if (!data) return (
    <div className="auth-container">
      <div className="auth-card" style={{ textAlign: 'center' }}>
        <div className="auth-header">
          <h1>Complete Your Profile</h1>
          <p>Your donor profile is not set up yet. Please complete it to access your Health Passport.</p>
        </div>
        <button className="btn btn-primary btn-block btn-lg" onClick={() => navigate('/donor/complete-profile')}>
          Complete Profile Now →
        </button>
      </div>
    </div>
  );

  return (
    <div className="dashboard-container max-w-4xl mx-auto p-4 mt-6">
      <div className="dashboard-card" style={{ background: 'linear-gradient(135deg, var(--card-bg) 0%, rgba(220,38,38,0.05) 100%)' }}>
        <h1 className="text-3xl font-bold mb-2" style={{ color: 'var(--primary-color)' }}>Donor Health Passport</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>A trusted record of your donation journey and health trends.</p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
          
          <div>
             <h2 className="text-xl font-bold mb-4" style={{ color: 'var(--text-primary)' }}>Donation History</h2>
             {data.timeline && data.timeline.length > 0 ? (
               <div style={{ borderLeft: '3px solid var(--primary-color)', marginLeft: '1rem', paddingLeft: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                 {data.timeline.map((entry, idx) => (
                   <div key={idx} style={{ position: 'relative' }}>
                     <div style={{ position: 'absolute', left: '-2.15rem', top: '0', width: '15px', height: '15px', borderRadius: '50%', backgroundColor: 'var(--primary-color)' }}></div>
                     <span style={{ fontSize: '14px', color: 'var(--text-muted)' }}>{new Date(entry.donation_date).toLocaleDateString()}</span>
                     <div style={{ fontWeight: 'bold' }}>{entry.donation_type.toUpperCase()} Donation</div>
                     <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
                       Hemoglobin: {entry.hemoglobin_level} g/dL | Blood Pressure: {entry.blood_pressure}
                     </div>
                   </div>
                 ))}
               </div>
             ) : (
               <div style={{ color: 'var(--text-muted)' }}>No donations recorded yet.</div>
             )}
          </div>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
             <div style={{ padding: '1.5rem', backgroundColor: 'var(--surface-color)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                <h2 className="text-xl font-bold mb-2">Health Snapshot</h2>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border-color)' }}>
                   <span style={{ color: 'var(--text-secondary)' }}>Blood Type</span>
                   <span style={{ fontWeight: 'bold', color: 'var(--primary-color)' }}>{data.blood_type || 'Pending'}</span>
                </div>
                {data.recent_vitals && (
                  <>
                     <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid var(--border-color)' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>Last Hemoglobin</span>
                        <span style={{ fontWeight: 'bold' }}>{data.recent_vitals.hemoglobin_level} g/dL</span>
                     </div>
                     <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>Last BP</span>
                        <span style={{ fontWeight: 'bold' }}>{data.recent_vitals.blood_pressure}</span>
                     </div>
                  </>
                )}
             </div>
             
             <div style={{ padding: '1.5rem', backgroundColor: 'var(--surface-color)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                <h2 className="text-xl font-bold mb-2">Milestone Badges</h2>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                   <span style={{ background: 'linear-gradient(135deg, #10b981, #059669)', color: 'white', padding: '6px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold' }}>
                     Verified Donor
                   </span>
                   {data.total_donations > 0 && (
                     <span style={{ background: 'linear-gradient(135deg, #3b82f6, #2563eb)', color: 'white', padding: '6px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold' }}>
                       First Drop
                     </span>
                   )}
                   {data.total_donations >= 5 && (
                     <span style={{ background: 'linear-gradient(135deg, #8b5cf6, #7c3aed)', color: 'white', padding: '6px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold' }}>
                       Bronze Saver (5+)
                     </span>
                   )}
                </div>
             </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PassportView;

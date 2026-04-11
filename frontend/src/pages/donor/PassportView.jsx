import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import * as donorAPI from '../../api/donor';

const PassportView = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileMissing, setProfileMissing] = useState(false);

  useEffect(() => {
    const fetchPassport = async () => {
      try {
        // Step 1: Get the donor profile to get the real donors.id
        const profileRes = await donorAPI.getMyProfile();
        const donorId = profileRes.donor.id;

        // Step 2: Use donor.id (donors table pk) to fetch passport
        const res = await donorAPI.getHealthPassport(donorId);
        setData(res);
      } catch (err) {
        if (err.response?.status === 404) {
          setProfileMissing(true);
        }
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    if (user?.id) fetchPassport();
  }, [user]);

  if (loading) return <div>Loading Health Passport...</div>;
  if (profileMissing || !data) return (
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
             {data.donations && data.donations.length > 0 ? (
               <div style={{ borderLeft: '3px solid var(--primary-color)', marginLeft: '1rem', paddingLeft: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                 {data.donations.map((entry, idx) => (
                   <div key={idx} style={{ position: 'relative' }}>
                     <div style={{ position: 'absolute', left: '-2.15rem', top: '0', width: '15px', height: '15px', borderRadius: '50%', backgroundColor: 'var(--primary-color)' }}></div>
                     <span style={{ fontSize: '14px', color: 'var(--text-muted)' }}>{new Date(entry.donation_date).toLocaleDateString()}</span>
                     <div style={{ fontWeight: 'bold' }}>{entry.donation_type.toUpperCase()} Donation</div>
                     <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
                       Hemoglobin: {entry.hemoglobin_reading || 'N/A'} {entry.hemoglobin_reading && 'g/dL'}
                     </div>
                   </div>
                 ))}
               </div>
             ) : (
               <div style={{ color: 'var(--text-muted)' }}>No donations recorded yet.</div>
             )}
             
             <h2 className="text-xl font-bold mb-4" style={{ color: 'var(--text-primary)', marginTop: '2.5rem' }}>Doctor Visits Log</h2>
             {data.doctor_visits && data.doctor_visits.length > 0 ? (
               <div style={{ borderLeft: '3px solid #3b82f6', marginLeft: '1rem', paddingLeft: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                 {data.doctor_visits.map((entry, idx) => (
                   <div key={idx} style={{ position: 'relative' }}>
                     <div style={{ position: 'absolute', left: '-2.15rem', top: '0', width: '15px', height: '15px', borderRadius: '50%', backgroundColor: '#3b82f6' }}></div>
                     <span style={{ fontSize: '14px', color: 'var(--text-muted)' }}>{new Date(entry.visit_date).toLocaleDateString()}</span>
                     <div style={{ fontWeight: 'bold' }}>{entry.hospital_name || 'Hospital'} - Dr. {entry.doctor_name}</div>
                     <div style={{ color: 'var(--text-secondary)', fontSize: '14px', marginTop: '4px' }}>
                       {entry.diagnosis_notes || 'No notes provided'}
                     </div>
                   </div>
                 ))}
               </div>
             ) : (
               <div style={{ color: 'var(--text-muted)' }}>No doctor visits recorded.</div>
             )}
          </div>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
             <div style={{ padding: '1.5rem', backgroundColor: 'var(--surface-color)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
               <h2 className="text-xl font-bold mb-4" style={{ color: 'var(--text-primary)' }}>Prescriptions</h2>
               {data.doctor_visits && data.doctor_visits.some(v => v.prescriptions?.length > 0) ? (
                 <div style={{ display: 'grid', gap: '1rem' }}>
                   {data.doctor_visits.flatMap(v => v.prescriptions.map((rx, idx) => (
                     <div key={`${v.id}-${idx}`} style={{ padding: '1rem', backgroundColor: 'var(--bg-color)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                       <div style={{ fontWeight: 'bold', color: '#8b5cf6' }}>{rx.medicine_name}</div>
                       <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
                         {rx.dosage && <span>{rx.dosage}</span>} {rx.duration && <span> ({rx.duration})</span>}
                       </div>
                       {rx.instructions && <div style={{ fontSize: '12px', marginTop: '4px' }}>{rx.instructions}</div>}
                       <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>Prescribed: {new Date(v.visit_date).toLocaleDateString()}</div>
                     </div>
                   )))}
                 </div>
               ) : (
                 <div style={{ color: 'var(--text-muted)' }}>No prescriptions recorded.</div>
               )}
             </div>
             <div style={{ padding: '1.5rem', backgroundColor: 'var(--surface-color)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                <h2 className="text-xl font-bold mb-2">Health Snapshot</h2>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border-color)' }}>
                   <span style={{ color: 'var(--text-secondary)' }}>Blood Type</span>
                   <span style={{ fontWeight: 'bold', color: 'var(--primary-color)' }}>{data.donor.blood_type || 'Pending'}</span>
                </div>
                {data.hemoglobinReadings && data.hemoglobinReadings.length > 0 && (
                  <>
                     <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid var(--border-color)' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>Last Hemoglobin</span>
                        <span style={{ fontWeight: 'bold' }}>{data.hemoglobinReadings[0].value} g/dL</span>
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
                   {data.donor.total_donations > 0 && (
                     <span style={{ background: 'linear-gradient(135deg, #3b82f6, #2563eb)', color: 'white', padding: '6px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold' }}>
                       First Drop
                     </span>
                   )}
                   {data.donor.total_donations >= 5 && (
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

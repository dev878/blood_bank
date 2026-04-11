import React, { useState, useEffect } from 'react';
import * as inventoryAPI from '../../api/inventory';

const WastageView = () => {
  const [expiring, setExpiring] = useState([]);
  const [wastage, setWastage] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [expRes, wasRes] = await Promise.all([
        inventoryAPI.getExpiring(),
        inventoryAPI.getWastage()
      ]);
      setExpiring(expRes.data.expiring || []);
      setWastage(wasRes.data.wastage || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDiscard = async (id) => {
    const reason = prompt('Please enter the reason for discarding this unit (e.g. Expired, Damaged):');
    if (!reason) return;
    try {
      await inventoryAPI.discardItem(id, { reason });
      fetchData(); // Refresh both lists
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to discard unit');
    }
  };

  if (loading) return <div>Loading monitoring engine...</div>;

  return (
    <div className="dashboard-container max-w-7xl mx-auto p-4 mt-6 flex gap-6">
      
      <div className="dashboard-card flex-1">
        <h2 className="text-xl font-bold mb-2 flex items-center justify-between" style={{ color: '#ef4444' }}>
          <span>⚠️ Expiry Alerts</span>
          <span style={{ background: '#ef4444', color: 'white', padding: '2px 8px', borderRadius: '12px', fontSize: '14px' }}>{expiring.length} Needs Attention</span>
        </h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '14px' }}>Units expiring within 7 days.</p>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {expiring.map(unit => (
            <div key={unit.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: '1rem', background: 'var(--surface-color)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
               <div>
                  <div style={{ color: '#ef4444', fontWeight: 'bold', fontSize: '1.2rem' }}>{unit.blood_type}</div>
                  <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>Expires: {new Date(unit.expiry_date).toLocaleDateString()} ({unit.days_until_expiry} days left)</div>
               </div>
               <button onClick={() => handleDiscard(unit.id)} className="btn" style={{ background: 'transparent', border: '1px solid #ef4444', color: '#ef4444' }}>Discard / Mark Wasted</button>
            </div>
          ))}
          {expiring.length === 0 && (
             <div style={{ padding: '2rem', textAlign: 'center', color: '#10b981', background: 'rgba(16, 185, 129, 0.1)', borderRadius: '8px' }}>
                ✓ No inventory expiring within 7 days.
             </div>
          )}
        </div>
      </div>

      <div className="dashboard-card flex-1">
        <h2 className="text-xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>Wastage Log</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '14px' }}>Immutable audit trail of discarded units.</p>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {wastage.map(log => (
            <div key={log.id} style={{ background: 'var(--surface-color)', padding: '1rem', borderRadius: '8px', borderLeft: '4px solid #f97316' }}>
               <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                 <span style={{ fontWeight: 'bold' }}>{log.blood_type} unit discarded</span>
                 <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>{new Date(log.created_at).toLocaleString()}</span>
               </div>
               <div style={{ fontSize: '14px' }}>Reason: <span style={{ color: 'var(--text-primary)' }}>{log.reason}</span></div>
               <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>Logged by: {log.discarded_by_name || 'Staff'}</div>
            </div>
          ))}
          {wastage.length === 0 && (
             <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>No wastage recorded. Excellent!</div>
          )}
        </div>
      </div>
      
    </div>
  );
};

export default WastageView;

import React, { useState, useEffect } from 'react';
import * as requestAPI from '../../api/request';

const RequestsView = () => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRequests();
  }, []);

  const fetchRequests = async () => {
    try {
      const res = await requestAPI.getAllRequests();
      setRequests(res || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleFulfill = async (id, pendingUnits) => {
    const unitsToFulfill = prompt(`How many units are you dispatching to fulfill this request? (Pending: ${pendingUnits})`);
    
    if (!unitsToFulfill || isNaN(unitsToFulfill) || Number(unitsToFulfill) <= 0) {
      if (unitsToFulfill !== null) alert("Please enter a valid number of units.");
      return;
    }

    if (Number(unitsToFulfill) > pendingUnits) {
      alert("You cannot fulfill more units than requested!");
      return;
    }

    try {
      await requestAPI.fulfillRequest(id, { units_provided: Number(unitsToFulfill) });
      fetchRequests(); // refresh the list
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to fulfill request');
    }
  };

  if (loading) return <div>Loading broadcasted requests...</div>;

  return (
    <div className="dashboard-container max-w-7xl mx-auto p-4 mt-6">
      <div className="dashboard-card">
        <h1 className="text-3xl font-bold mb-2">Hospital Network Requests</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
          Real-time broadcasts from connected hospitals and clinics. Fulfill them to dispatch units.
        </p>

        <div style={{ display: 'grid', gap: '1.5rem', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
          {requests.map(req => {
            const isCompleted = req.status === 'fulfilled';
            const pendingUnits = req.units_required - req.units_fulfilled;
            
            return (
              <div key={req.id} style={{ 
                background: 'var(--surface-color)', 
                padding: '1.5rem', 
                borderRadius: '12px',
                borderTop: req.urgency === 'critical' ? '4px solid #ef4444' : req.urgency === 'urgent' ? '4px solid #eab308' : '4px solid #3b82f6',
                boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between'
              }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                    <h3 style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--primary-color)' }}>
                      {req.blood_group} <span style={{ fontSize: '1rem', color: 'var(--text-secondary)' }}>x{req.units_required}</span>
                    </h3>
                    <span style={{ 
                      padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold', textTransform: 'uppercase',
                      backgroundColor: req.urgency === 'critical' ? 'rgba(239, 68, 68, 0.2)' : req.urgency === 'urgent' ? 'rgba(234, 179, 8, 0.2)' : 'rgba(59, 130, 246, 0.2)',
                      color: req.urgency === 'critical' ? '#ef4444' : req.urgency === 'urgent' ? '#eab308' : '#3b82f6'
                    }}>
                      {req.urgency}
                    </span>
                  </div>
                  
                  <div style={{ fontSize: '14px', marginBottom: '1rem' }}>
                     <div style={{ fontWeight: 'bold', color: 'var(--text-primary)' }}>{req.hospital_name}</div>
                     <div style={{ color: 'var(--text-muted)' }}>{req.city}, {req.state}</div>
                  </div>

                  {(req.patient_name || req.patient_gender) && (
                    <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                      {req.patient_name && <span>Patient: {req.patient_name}</span>}
                      {req.patient_name && req.patient_gender && <span> &middot; </span>}
                      {req.patient_gender && <span style={{ fontStyle: 'italic' }}>{req.patient_gender}</span>}
                    </div>
                  )}
                  
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '13px', marginBottom: '1.5rem', padding: '0.75rem', backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                    <div>
                       <div style={{ color: 'var(--text-muted)' }}>Status</div>
                       <div style={{ fontWeight: 'bold', color: isCompleted ? '#10b981' : 'var(--text-primary)', textTransform: 'capitalize' }}>{req.status.replace('_', ' ')}</div>
                    </div>
                    <div>
                       <div style={{ color: 'var(--text-muted)' }}>Fulfilled</div>
                       <div style={{ fontWeight: 'bold' }}>{req.units_fulfilled} / {req.units_required}</div>
                    </div>
                    <div style={{ gridColumn: '1 / -1', marginTop: '4px' }}>
                       <div style={{ color: 'var(--text-muted)' }}>Required By</div>
                       <div style={{ fontWeight: 'bold', color: new Date(req.required_by) < new Date() && !isCompleted ? '#ef4444' : 'var(--text-primary)' }}>
                          {new Date(req.required_by).toLocaleString()}
                       </div>
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: 'auto' }}>
                  {!isCompleted ? (
                    <button 
                      onClick={() => handleFulfill(req.id, pendingUnits)}
                      className="btn btn-primary btn-block"
                      style={{ background: 'var(--primary-color)', color: 'white' }}
                    >
                      Dispatch / Fulfill Units
                    </button>
                  ) : (
                    <button className="btn btn-block" disabled style={{ opacity: 0.5, cursor: 'not-allowed', border: '1px solid #10b981', color: '#10b981' }}>
                      Fully Fulfilled ✓
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {requests.length === 0 && (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--text-muted)', padding: '3rem 0' }}>
               No active blood requests from hospitals at this time.
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default RequestsView;

import React, { useState, useEffect } from 'react';
import * as requestAPI from '../../api/request';
import * as hospitalAPI from '../../api/hospital';

const HospitalDashboard = () => {
  const [profile, setProfile] = useState(null);
  const [isRegistering, setIsRegistering] = useState(true);
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState([]);
  const [newRequest, setNewRequest] = useState({ urgency: 'routine', blood_group: 'A+', units_required: 1, patient_name: '', patient_gender: '', diagnosis: '', required_by_date: '', required_by_time: '' });

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      const data = await hospitalAPI.getProfile();
      setProfile(data);
      setIsRegistering(false);
      fetchRequests();
    } catch (err) {
      setIsRegistering(true);
      console.log('Registration required or API unavailable');
    } finally {
      setLoading(false);
    }
  };

  const fetchRequests = async () => {
    try {
      const data = await requestAPI.getMyRequests();
      setRequests(data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData.entries());
    try {
      await hospitalAPI.register(data);
      setIsRegistering(false);
      fetchProfile();
    } catch (err) {
      alert(err.response?.data?.error || 'Registration failed');
    }
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        urgency: newRequest.urgency,
        patient_name: newRequest.patient_name,
        patient_gender: newRequest.patient_gender,
        diagnosis: newRequest.diagnosis,
        required_by: `${newRequest.required_by_date}T${newRequest.required_by_time}`,
        requests: [{ blood_group: newRequest.blood_group, units_required: parseInt(newRequest.units_required) }]
      };
      await requestAPI.createRequest(payload);
      fetchRequests();
      alert('Request created successfully!');
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to create request');
    }
  };

  if (loading) return <div>Loading dashboard...</div>;

  if (isRegistering) {
    return (
      <div className="auth-container">
        <div className="auth-card" style={{ maxWidth: '600px' }}>
          <div className="auth-header">
            <h1>Complete Hospital Profile</h1>
            <p>We need a few details to verify your hospital/clinic</p>
          </div>
          <form onSubmit={handleRegister}>
            <div className="form-group">
              <label className="form-label">Hospital / Clinic Name</label>
              <input name="hospital_name" className="form-input" placeholder="e.g. City General Hospital" required />
            </div>
            
            <div className="form-group">
              <label className="form-label">Official Registration No. (Optional)</label>
              <input name="registration_no" className="form-input" placeholder="e.g. HOSP-9921-XX" />
            </div>
            
            <div className="form-group">
              <label className="form-label">Full Address</label>
              <textarea name="address" className="form-textarea" placeholder="123 Medical Drive..." rows="2" required></textarea>
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label">City</label>
                <input name="city" className="form-input" placeholder="City" required />
              </div>
              <div className="form-group">
                <label className="form-label">State</label>
                <input name="state" className="form-input" placeholder="State/Region" required />
              </div>
            </div>
            
            <div className="form-group">
              <label className="form-label">Zip Code</label>
              <input name="zip_code" className="form-input" placeholder="Zip/Postal Code" />
            </div>

            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading}>
              {loading ? 'Submitting...' : 'Complete Registration'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-container max-w-7xl mx-auto p-4 flex gap-6 mt-4">
      <div className="dashboard-card flex-1">
        <h2 className="text-xl font-bold mb-4" style={{ color: 'var(--text-primary)' }}>Urgent Blood Request</h2>
        <form onSubmit={handleCreateRequest} className="mt-4">
          <div className="form-group">
            <label className="form-label">Urgency Level</label>
            <select value={newRequest.urgency} onChange={e => setNewRequest({...newRequest, urgency: e.target.value})} className="form-select">
              <option value="routine">Routine</option>
              <option value="urgent">Urgent</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label">Blood Group</label>
              <select value={newRequest.blood_group} onChange={e => setNewRequest({...newRequest, blood_group: e.target.value})} className="form-select">
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => <option key={bg} value={bg}>{bg}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Units Needed</label>
              <input type="number" min="1" value={newRequest.units_required} onChange={e => setNewRequest({...newRequest, units_required: e.target.value})} className="form-input" required />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label">Patient Name (Optional)</label>
              <input type="text" value={newRequest.patient_name} onChange={e => setNewRequest({...newRequest, patient_name: e.target.value})} className="form-input" />
            </div>
            <div className="form-group">
              <label className="form-label">Patient Gender</label>
              <select value={newRequest.patient_gender} onChange={e => setNewRequest({...newRequest, patient_gender: e.target.value})} className="form-select">
                <option value="">Select gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label">Required By Date</label>
              <input type="date" value={newRequest.required_by_date} onChange={e => setNewRequest({...newRequest, required_by_date: e.target.value})} required className="form-input" />
            </div>
            <div className="form-group">
              <label className="form-label">Required By Time</label>
              <input type="time" value={newRequest.required_by_time} onChange={e => setNewRequest({...newRequest, required_by_time: e.target.value})} required className="form-input" />
            </div>
          </div>
          <button type="submit" className="btn btn-primary btn-block">Broadcast Request To Blood Banks</button>
        </form>
      </div>

      <div className="dashboard-card flex-1">
        <h2 className="text-xl font-bold mb-4" style={{ color: 'var(--text-primary)' }}>My Requests</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {requests.map(req => (
            <div key={req.id} style={{ 
              background: 'var(--surface-color)', 
              padding: '1rem', 
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              boxShadow: '0 4px 6px rgba(0,0,0,0.1)' 
            }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '1.25rem', fontWeight: 'bold', color: 'var(--primary-color)' }}>
                    {req.blood_group} &nbsp;({req.units_required} Units)
                  </span>
                </div>
                <div>
                  <span style={{ 
                    padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold', textTransform: 'uppercase',
                    backgroundColor: req.urgency === 'critical' ? 'rgba(239, 68, 68, 0.2)' : 'rgba(234, 179, 8, 0.2)',
                    color: req.urgency === 'critical' ? '#ef4444' : '#eab308'
                  }}>
                    {req.urgency}
                  </span>
                  <span style={{ marginLeft: '10px', fontSize: '14px', color: 'var(--text-secondary)' }}>
                    Status: <span style={{ color: 'var(--text-primary)', fontWeight: 'bold' }}>{req.status}</span>
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', fontSize: '14px', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
                  <div>Fulfilled: {req.units_fulfilled} / {req.units_required}</div>
                  <div>Needed By: {new Date(req.required_by).toLocaleDateString()}</div>
                </div>
              </div>
            </div>
          ))}
          {requests.length === 0 && (
             <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem 0' }}>No requests submitted yet.</div>
          )}
        </div>
      </div>
    </div>
  );
};

export default HospitalDashboard;

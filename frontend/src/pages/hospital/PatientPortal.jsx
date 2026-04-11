import React, { useState } from 'react';
import * as donorAPI from '../../api/donor';
import api from '../../api/client';

const PatientPortal = () => {
  const [donorId, setDonorId] = useState('');
  const [donor, setDonor] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Visit Form State
  const [doctorName, setDoctorName] = useState('');
  const [diagnosisNotes, setDiagnosisNotes] = useState('');
  const [prescriptions, setPrescriptions] = useState([{ medicine_name: '', dosage: '', duration: '', instructions: '' }]);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!donorId) return;
    setLoading(true);
    setError('');
    try {
      const data = await donorAPI.getDonor(donorId);
      setDonor(data.donor);
    } catch (err) {
      setError('Patient not found.');
      setDonor(null);
    } finally {
      setLoading(false);
    }
  };

  const handleAddRx = () => {
    setPrescriptions([...prescriptions, { medicine_name: '', dosage: '', duration: '', instructions: '' }]);
  };

  const handleRxChange = (index, field, value) => {
    const updated = [...prescriptions];
    updated[index][field] = value;
    setPrescriptions(updated);
  };

  const handleSubmitVisit = async (e) => {
    e.preventDefault();
    if (!donor) return;
    try {
      setLoading(true);
      await api.post(`/donors/${donor.id}/visits`, {
        doctor_name: doctorName,
        diagnosis_notes: diagnosisNotes,
        prescriptions: prescriptions.filter(p => p.medicine_name.trim() !== ''),
      });
      alert('Medical Visit Logged Successfully!');
      setDoctorName('');
      setDiagnosisNotes('');
      setPrescriptions([{ medicine_name: '', dosage: '', duration: '', instructions: '' }]);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to log visit.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="dashboard-container max-w-4xl mx-auto p-4 mt-6">
      <div className="dashboard-card">
        <h1 className="text-3xl font-bold mb-4" style={{ color: 'var(--text-primary)' }}>Patient Medical Portal</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>Look up a patient by their BloodBridge ID to log a doctor visit and prescriptions.</p>

        <form onSubmit={handleSearch} style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
          <input 
            type="number" 
            className="form-input flex-1" 
            placeholder="Enter Patient ID (e.g. 1)" 
            value={donorId} 
            onChange={(e) => setDonorId(e.target.value)} 
          />
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Searching...' : 'Lookup Patient'}
          </button>
        </form>

        {error && <div className="alert alert-error mb-4">{error}</div>}

        {donor && (
          <div style={{ padding: '1.5rem', backgroundColor: 'var(--surface-color)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <h2 className="text-xl font-bold mb-4">Patient: {donor.full_name} (Blood Type: {donor.blood_type})</h2>
            
            <form onSubmit={handleSubmitVisit}>
              <div className="form-group">
                <label className="form-label">Doctor's Name</label>
                <input type="text" className="form-input" required value={doctorName} onChange={e => setDoctorName(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Diagnosis / Notes</label>
                <textarea className="form-textarea" value={diagnosisNotes} onChange={e => setDiagnosisNotes(e.target.value)}></textarea>
              </div>

              <h3 className="font-bold mb-2 mt-4 text-purple-600">Prescriptions</h3>
              {prescriptions.map((rx, idx) => (
                <div key={idx} style={{ display: 'grid', gap: '1rem', gridTemplateColumns: '1fr 1fr 1fr 1fr', marginBottom: '1rem' }}>
                  <input type="text" className="form-input" placeholder="Medicine Name" value={rx.medicine_name} onChange={e => handleRxChange(idx, 'medicine_name', e.target.value)} />
                  <input type="text" className="form-input" placeholder="Dosage (e.g. 500mg)" value={rx.dosage} onChange={e => handleRxChange(idx, 'dosage', e.target.value)} />
                  <input type="text" className="form-input" placeholder="Duration (e.g. 5 days)" value={rx.duration} onChange={e => handleRxChange(idx, 'duration', e.target.value)} />
                  <input type="text" className="form-input" placeholder="Instructions" value={rx.instructions} onChange={e => handleRxChange(idx, 'instructions', e.target.value)} />
                </div>
              ))}
              <button type="button" onClick={handleAddRx} className="btn mb-4" style={{ backgroundColor: 'var(--border-color)', color: 'white' }}>+ Add Another Medicine</button>

              <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
                Log Visit & Prescriptions
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

export default PatientPortal;

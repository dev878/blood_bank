import { useState, useEffect, useCallback } from 'react';
import { Building2, ClipboardList, Plus, Send, XCircle } from 'lucide-react';
import * as requestAPI from '../../api/request';
import * as hospitalAPI from '../../api/hospital';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import StatusBadge from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastProvider';
import {
  AlertBanner,
  FieldLabel,
  inputBaseClass,
  selectBaseClass,
  textareaBaseClass,
} from '../../components/ui/FormControls';

const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const INITIAL_REQUEST_FORM = {
  urgency: 'routine',
  blood_group: 'A+',
  units_required: 1,
  patient_name: '',
  patient_gender: '',
  diagnosis: '',
  notes: '',
  required_by_date: '',
  required_by_time: '12:00',
};

export default function HospitalDashboard() {
  const toast = useToast();

  const [profile, setProfile] = useState(null);
  const [needsRegistration, setNeedsRegistration] = useState(false);
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [newRequest, setNewRequest] = useState(INITIAL_REQUEST_FORM);

  // Registration state
  const [regForm, setRegForm] = useState({
    hospital_name: '',
    registration_no: '',
    address: '',
    city: '',
    state: '',
    zip_code: '',
  });
  const [regError, setRegError] = useState('');
  const [regLoading, setRegLoading] = useState(false);

  // Cancel confirmation modal
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelLoading, setCancelLoading] = useState(false);

  const fetchRequests = useCallback(async () => {
    try {
      const data = await requestAPI.getMyRequests();
      setRequests(data.requests || []);
    } catch {
      toast.error('Failed to load your hospital requests.');
    }
  }, [toast]);

  const fetchProfile = useCallback(async () => {
    try {
      const data = await hospitalAPI.getProfile();
      setProfile(data.hospital || data);
      setNeedsRegistration(false);
      await fetchRequests();
    } catch (err) {
      if (err.response?.status === 404) {
        setNeedsRegistration(true);
      } else {
        setNeedsRegistration(true);
      }
    } finally {
      setLoading(false);
    }
  }, [fetchRequests]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const handleRegisterHospital = async (e) => {
    e.preventDefault();
    setRegError('');
    setRegLoading(true);
    try {
      const res = await hospitalAPI.register({
        hospital_name: regForm.hospital_name.trim(),
        registration_no: regForm.registration_no.trim() || undefined,
        address: regForm.address.trim(),
        city: regForm.city.trim(),
        state: regForm.state.trim(),
        zip_code: regForm.zip_code.trim() || undefined,
      });
      setProfile(res.hospital || res);
      setNeedsRegistration(false);
      toast.success('Hospital profile verified and activated.');
      fetchRequests();
    } catch (err) {
      setRegError(err.response?.data?.error || 'Hospital registration failed.');
    } finally {
      setRegLoading(false);
    }
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const localDateTime = new Date(
        `${newRequest.required_by_date}T${newRequest.required_by_time || '12:00'}`
      );
      const requiredBy = Number.isNaN(localDateTime.getTime())
        ? `${newRequest.required_by_date}T${newRequest.required_by_time || '12:00'}`
        : localDateTime.toISOString();
      await requestAPI.createRequest({
        urgency: newRequest.urgency,
        patient_name: newRequest.patient_name.trim(),
        patient_gender: newRequest.patient_gender || undefined,
        diagnosis: newRequest.diagnosis.trim() || undefined,
        notes: newRequest.notes.trim() || undefined,
        required_by: requiredBy,
        requests: [
          {
            blood_group: newRequest.blood_group,
            units_required: parseInt(newRequest.units_required, 10),
          },
        ],
      });
      toast.success('Blood request broadcast to partner blood banks.');
      setNewRequest(INITIAL_REQUEST_FORM);
      await fetchRequests();
    } catch (err) {
      setFormError(err.response?.data?.error || 'Failed to submit blood request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelLoading(true);
    try {
      await requestAPI.cancelRequest(cancelTarget.id);
      toast.info(`Request #${cancelTarget.id} (${cancelTarget.blood_group}) cancelled.`);
      setCancelTarget(null);
      await fetchRequests();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to cancel request.');
    } finally {
      setCancelLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-96 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
          <div className="h-96 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
        </div>
      </div>
    );
  }

  if (needsRegistration) {
    return (
      <Card className="max-w-xl mx-auto p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="h-10 w-10 rounded-lg bg-[#FEF2F2] border border-red-200 flex items-center justify-center text-[#DC2626]">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#0F172A]">
              Complete Hospital Profile
            </h1>
            <p className="text-xs text-[#64748B]">
              Verify your clinical facility before broadcasting blood requests
            </p>
          </div>
        </div>

        {regError && (
          <AlertBanner tone="error" className="mb-4">
            {regError}
          </AlertBanner>
        )}

        <form onSubmit={handleRegisterHospital} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel htmlFor="hosp-name" required>
                Hospital / Clinic Name
              </FieldLabel>
              <input
                id="hosp-name"
                type="text"
                className={inputBaseClass}
                placeholder="City General Hospital"
                value={regForm.hospital_name}
                onChange={(e) =>
                  setRegForm({ ...regForm, hospital_name: e.target.value })
                }
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="hosp-regno">
                Official Registration No.
              </FieldLabel>
              <input
                id="hosp-regno"
                type="text"
                className={`${inputBaseClass} font-mono`}
                placeholder="HOSP-9921-XX"
                value={regForm.registration_no}
                onChange={(e) =>
                  setRegForm({ ...regForm, registration_no: e.target.value })
                }
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="hosp-address" required>
              Full Address
            </FieldLabel>
            <textarea
              id="hosp-address"
              rows={2}
              className={textareaBaseClass}
              placeholder="123 Medical Drive"
              value={regForm.address}
              onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <FieldLabel htmlFor="hosp-city" required>
                City
              </FieldLabel>
              <input
                id="hosp-city"
                type="text"
                className={inputBaseClass}
                placeholder="City"
                value={regForm.city}
                onChange={(e) => setRegForm({ ...regForm, city: e.target.value })}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="hosp-state" required>
                State
              </FieldLabel>
              <input
                id="hosp-state"
                type="text"
                className={inputBaseClass}
                placeholder="State"
                value={regForm.state}
                onChange={(e) => setRegForm({ ...regForm, state: e.target.value })}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="hosp-zip">Zip Code</FieldLabel>
              <input
                id="hosp-zip"
                type="text"
                className={`${inputBaseClass} font-mono`}
                placeholder="560001"
                value={regForm.zip_code}
                onChange={(e) => setRegForm({ ...regForm, zip_code: e.target.value })}
              />
            </div>
          </div>

          <Button type="submit" variant="primary" fullWidth loading={regLoading}>
            {regLoading ? 'Submitting...' : 'Activate Hospital Workspace'}
          </Button>
        </form>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Registered Hospital Profile Header */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="h-11 w-11 rounded-xl bg-[#FEF2F2] border border-red-200 text-[#DC2626] flex items-center justify-center shrink-0">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-[#0F172A] tracking-tight truncate">
                  {profile?.hospital_name || 'Hospital Workspace'}
                </h1>
                {profile?.registration_no && (
                  <span className="px-2 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0] font-mono text-[11px] text-[#475569]">
                    {profile.registration_no}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#64748B] mt-0.5 truncate">
                {[profile?.address, profile?.city, profile?.state]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#475569]">
            <div className="px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] tabular-nums">
              Active Requests:{' '}
              <strong className="text-[#0F172A]">
                {
                  requests.filter(
                    (r) => r.status === 'pending' || r.status === 'partially_fulfilled'
                  ).length
                }
              </strong>
            </div>
          </div>
        </div>
      </Card>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Broadcast Blood Request Form */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#DC2626]" />
              <CardTitle>Broadcast Blood Request</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {formError && (
              <AlertBanner tone="error" className="mb-4">
                {formError}
              </AlertBanner>
            )}

            <form onSubmit={handleCreateRequest} className="space-y-4">
              <div>
                <FieldLabel htmlFor="req-urgency" required>
                  Clinical Urgency Level
                </FieldLabel>
                <select
                  id="req-urgency"
                  className={selectBaseClass}
                  value={newRequest.urgency}
                  onChange={(e) =>
                    setNewRequest({ ...newRequest, urgency: e.target.value })
                  }
                >
                  <option value="routine">Routine — Scheduled procedure</option>
                  <option value="urgent">Urgent — Needed within hours</option>
                  <option value="critical">Critical — Immediate emergency</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <FieldLabel htmlFor="req-blood" required>
                    Blood Group
                  </FieldLabel>
                  <select
                    id="req-blood"
                    className={selectBaseClass}
                    value={newRequest.blood_group}
                    onChange={(e) =>
                      setNewRequest({ ...newRequest, blood_group: e.target.value })
                    }
                  >
                    {BLOOD_TYPES.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FieldLabel htmlFor="req-units" required>
                    Units Required
                  </FieldLabel>
                  <input
                    id="req-units"
                    type="number"
                    min={1}
                    max={50}
                    step={1}
                    className={`${inputBaseClass} tabular-nums`}
                    value={newRequest.units_required}
                    onChange={(e) =>
                      setNewRequest({
                        ...newRequest,
                        units_required: e.target.value,
                      })
                    }
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <FieldLabel htmlFor="req-patient" required>
                    Patient Name
                  </FieldLabel>
                  <input
                    id="req-patient"
                    type="text"
                    className={inputBaseClass}
                    placeholder="Patient name or confidential ID"
                    value={newRequest.patient_name}
                    onChange={(e) =>
                      setNewRequest({ ...newRequest, patient_name: e.target.value })
                    }
                    required
                  />
                </div>

                <div>
                  <FieldLabel htmlFor="req-gender">Patient Gender</FieldLabel>
                  <select
                    id="req-gender"
                    className={selectBaseClass}
                    value={newRequest.patient_gender}
                    onChange={(e) =>
                      setNewRequest({
                        ...newRequest,
                        patient_gender: e.target.value,
                      })
                    }
                  >
                    <option value="">Select gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="req-diagnosis">Clinical Diagnosis</FieldLabel>
                <input
                  id="req-diagnosis"
                  type="text"
                  className={inputBaseClass}
                  placeholder="e.g. Post-operative hemorrhage, Severe anemia"
                  value={newRequest.diagnosis}
                  onChange={(e) =>
                    setNewRequest({ ...newRequest, diagnosis: e.target.value })
                  }
                />
              </div>

              <div>
                <FieldLabel htmlFor="req-notes">Additional Notes</FieldLabel>
                <textarea
                  id="req-notes"
                  rows={2}
                  className={textareaBaseClass}
                  placeholder="Cross-match preferences, ward location, or transport instructions..."
                  value={newRequest.notes}
                  onChange={(e) =>
                    setNewRequest({ ...newRequest, notes: e.target.value })
                  }
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <FieldLabel htmlFor="req-date" required>
                    Required By Date
                  </FieldLabel>
                  <input
                    id="req-date"
                    type="date"
                    className={inputBaseClass}
                    value={newRequest.required_by_date}
                    onChange={(e) =>
                      setNewRequest({
                        ...newRequest,
                        required_by_date: e.target.value,
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <FieldLabel htmlFor="req-time" required>
                    Required By Time
                  </FieldLabel>
                  <input
                    id="req-time"
                    type="time"
                    className={inputBaseClass}
                    value={newRequest.required_by_time}
                    onChange={(e) =>
                      setNewRequest({
                        ...newRequest,
                        required_by_time: e.target.value,
                      })
                    }
                    required
                  />
                </div>
              </div>

              <Button type="submit" variant="primary" fullWidth loading={submitting}>
                <Send className="h-4 w-4" />
                {submitting ? 'Broadcasting...' : 'Broadcast Request to Blood Banks'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* My Requests */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-[#0284C7]" />
              <CardTitle>Submitted Requests</CardTitle>
            </div>
            <span className="text-xs text-[#64748B] tabular-nums">
              {requests.length} total
            </span>
          </CardHeader>
          <CardContent className="space-y-3">
            {requests.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="No blood requests yet"
                description="Use the request form to broadcast urgent or scheduled blood unit needs."
              />
            ) : (
              requests.map((req) => {
                const canCancel = req.status === 'pending';
                return (
                  <div
                    key={req.id}
                    className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-bold text-[#DC2626] tabular-nums">
                          {req.blood_group}
                        </span>
                        <span className="text-sm font-medium text-[#475569] tabular-nums">
                          ({req.units_required}{' '}
                          {Number(req.units_required) === 1 ? 'unit' : 'units'})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={req.urgency} />
                        <StatusBadge status={req.status} />
                      </div>
                    </div>

                    {(req.patient_name || req.diagnosis || req.notes) && (
                      <div className="text-xs text-[#475569] space-y-0.5">
                        {req.patient_name && (
                          <p>
                            Patient:{' '}
                            <strong className="text-[#0F172A]">
                              {req.patient_name}
                            </strong>
                          </p>
                        )}
                        {req.diagnosis && <p>Diagnosis: {req.diagnosis}</p>}
                        {req.notes && (
                          <p className="text-[#64748B]">Notes: {req.notes}</p>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0] text-xs text-[#64748B]">
                      <span className="tabular-nums">
                        Fulfilled:{' '}
                        <strong className="text-[#0F172A]">
                          {req.units_fulfilled || 0} / {req.units_required}
                        </strong>
                      </span>
                      <span className="tabular-nums">
                        Needed by: {new Date(req.required_by).toLocaleString()}
                      </span>
                    </div>

                    {canCancel && (
                      <div className="flex justify-end">
                        <Button
                          variant="dangerOutline"
                          size="xs"
                          onClick={() => setCancelTarget(req)}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel Request
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Cancel Confirmation Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Blood Request"
        description={
          cancelTarget
            ? `Are you sure you want to cancel your ${cancelTarget.blood_group} request (${cancelTarget.units_required} units)?`
            : ''
        }
      >
        <p className="text-xs text-[#475569] leading-relaxed">
          Cancelling stops blood bank staff from dispatching further units for this request. Any units already dispatched remain recorded.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => setCancelTarget(null)}
            disabled={cancelLoading}
          >
            Keep Request
          </Button>
          <Button
            variant="danger"
            onClick={handleConfirmCancel}
            loading={cancelLoading}
          >
            Confirm Cancel
          </Button>
        </div>
      </Modal>
    </div>
  );
}

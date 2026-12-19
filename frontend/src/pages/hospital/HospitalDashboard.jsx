import { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  ClipboardList,
  Clock,
  FileText,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import * as requestAPI from '../../api/request';
import * as hospitalAPI from '../../api/hospital';
import * as inventoryAPI from '../../api/inventory';
import { BLOOD_TYPES, COMPONENT_TYPES } from '../../utils/roles';
import {
  formatClinicalDateTime,
  formatCountdown,
  getTodayIsoLocal,
} from '../../utils/date';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { LedgerStrip } from '../../components/ui/StatCard';
import StatusBadge, { BloodGroupTag } from '../../components/ui/StatusBadge';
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

const createEmptyRow = () => ({
  blood_group: 'A+',
  component_type: 'Whole Blood',
  units_required: 1,
});

const INITIAL_REQUEST_FORM = {
  urgency: 'routine',
  patient_name: '',
  patient_gender: '',
  diagnosis: '',
  notes: '',
  required_by_date: '',
  required_by_time: '12:00',
  rows: [createEmptyRow()],
};

export default function HospitalDashboard() {
  const toast = useToast();
  const todayIso = getTodayIsoLocal();

  const [profile, setProfile] = useState(null);
  const [needsRegistration, setNeedsRegistration] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [loading, setLoading] = useState(true);

  const [requests, setRequests] = useState([]);
  const [stockByBank, setStockByBank] = useState([]);
  const [stockFlat, setStockFlat] = useState([]);
  const [stockError, setStockError] = useState('');
  const [stockBloodFilter, setStockBloodFilter] = useState('');
  const [stockComponentFilter, setStockComponentFilter] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [newRequest, setNewRequest] = useState(INITIAL_REQUEST_FORM);

  // Live SLA clock
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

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

  // Dispatch Traceability Drawer
  const [traceTarget, setTraceTarget] = useState(null);
  const [dispatches, setDispatches] = useState([]);
  const [traceLoading, setTraceLoading] = useState(false);

  const fetchStockExplorer = useCallback(async () => {
    setStockError('');
    try {
      const data = await inventoryAPI.getAvailability();
      setStockByBank(data.by_bank || []);
      setStockFlat(data.availability || []);
    } catch (err) {
      setStockError(
        err.response?.data?.error || 'Unable to load regional blood stock.'
      );
    }
  }, []);

  const fetchRequests = useCallback(async () => {
    try {
      const data = await requestAPI.getMyRequests();
      setRequests(data.requests || []);
    } catch {
      toast.error('Failed to load your hospital requests.');
    }
  }, [toast]);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setProfileError('');
    try {
      const data = await hospitalAPI.getProfile();
      setProfile(data.hospital || data);
      setNeedsRegistration(false);
      await Promise.all([fetchRequests(), fetchStockExplorer()]);
    } catch (err) {
      if (err.response?.status === 404) {
        setNeedsRegistration(true);
      } else {
        setNeedsRegistration(false);
        setProfileError(
          err.response?.data?.error ||
            'Failed to verify your hospital profile. Please retry.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [fetchRequests, fetchStockExplorer]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    if (!traceTarget) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') setTraceTarget(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [traceTarget]);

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
      await Promise.all([fetchRequests(), fetchStockExplorer()]);
    } catch (err) {
      setRegError(err.response?.data?.error || 'Hospital registration failed.');
    } finally {
      setRegLoading(false);
    }
  };

  const handleRowChange = (index, field, value) => {
    setNewRequest((prev) => ({
      ...prev,
      rows: prev.rows.map((row, idx) =>
        idx === index ? { ...row, [field]: value } : row
      ),
    }));
  };

  const handleAddRow = () => {
    setNewRequest((prev) => ({
      ...prev,
      rows: [...prev.rows, createEmptyRow()],
    }));
  };

  const handleRemoveRow = (index) => {
    setNewRequest((prev) => ({
      ...prev,
      rows: prev.rows.filter((_, idx) => idx !== index),
    }));
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    setFormError('');

    if (
      !newRequest.patient_name.trim() ||
      !newRequest.diagnosis.trim() ||
      !newRequest.notes.trim()
    ) {
      setFormError('Patient name, clinical diagnosis, and notes are mandatory.');
      return;
    }

    const localDateTime = new Date(
      `${newRequest.required_by_date}T${newRequest.required_by_time || '12:00'}`
    );
    if (Number.isNaN(localDateTime.getTime()) || localDateTime.getTime() <= Date.now()) {
      setFormError('Required-by date and time must be in the future.');
      return;
    }

    setSubmitting(true);
    try {
      const requiredByIso = localDateTime.toISOString();
      await requestAPI.createRequest({
        urgency: newRequest.urgency,
        patient_name: newRequest.patient_name.trim(),
        patient_gender: newRequest.patient_gender || undefined,
        diagnosis: newRequest.diagnosis.trim(),
        notes: newRequest.notes.trim(),
        required_by: requiredByIso,
        requests: newRequest.rows.map((r) => ({
          blood_group: r.blood_group,
          component_type: r.component_type,
          units_required: parseInt(r.units_required, 10),
        })),
      });
      toast.success('Blood request broadcast to partner blood banks.');
      setNewRequest({
        ...INITIAL_REQUEST_FORM,
        rows: [createEmptyRow()],
      });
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
      toast.info(
        `Request #${cancelTarget.id} (${cancelTarget.blood_group}) cancelled.`
      );
      setCancelTarget(null);
      await fetchRequests();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to cancel request.');
    } finally {
      setCancelLoading(false);
    }
  };

  const handleOpenTraceability = async (req) => {
    setTraceTarget(req);
    setTraceLoading(true);
    setDispatches([]);
    try {
      const res = await requestAPI.getDispatches(req.id);
      setDispatches(res.dispatches || []);
    } catch {
      toast.error('Failed to load dispatch traceability log.');
    } finally {
      setTraceLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 border-y border-[#E5E5E5] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-96 rounded-xl border border-[#E5E5E5] animate-pulse" />
          <div className="h-96 rounded-xl border border-[#E5E5E5] animate-pulse" />
        </div>
      </div>
    );
  }

  if (profileError) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <AlertBanner
          tone="error"
          title="Unable to Load Hospital Workspace"
          action={
            <Button variant="secondary" size="xs" onClick={fetchProfile}>
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          }
        >
          {profileError}
        </AlertBanner>
      </div>
    );
  }

  if (needsRegistration) {
    return (
      <Card className="max-w-xl mx-auto p-6">
        <div className="flex items-center gap-3 mb-5 pb-4 border-b border-[#E5E5E5]">
          <div className="h-10 w-10 rounded-lg bg-[#F3F4F6] border border-[#E5E5E5] flex items-center justify-center text-[#1C1D20]">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-lg font-semibold text-[#1C1D20]">
              Complete Hospital Profile
            </h1>
            <p className="text-xs text-[#6B6E75]">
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

  const activeRequestsCount = requests.filter(
    (r) => r.status === 'pending' || r.status === 'partially_fulfilled'
  ).length;
  const fulfilledCount = requests.filter((r) => r.status === 'fulfilled').length;
  const explorerRows = stockByBank.length > 0 ? stockByBank : stockFlat;
  const filteredExplorer = explorerRows.filter((row) => {
    if (stockBloodFilter && row.blood_type !== stockBloodFilter) return false;
    if (
      stockComponentFilter &&
      (row.component_type || 'Whole Blood') !== stockComponentFilter
    ) {
      return false;
    }
    return true;
  });
  const totalRegionalUnits = explorerRows.reduce(
    (s, r) => s + Number(r.units_available || 0),
    0
  );

  const ledgerItems = [
    {
      index: '01',
      eyebrow: 'ACTIVE ORDERS',
      value: String(activeRequestsCount),
      sublabel: 'Pending or partial fulfillment',
      tone: activeRequestsCount > 0 ? 'amber' : 'default',
    },
    {
      index: '02',
      eyebrow: 'FULFILLED ORDERS',
      value: String(fulfilledCount),
      sublabel: 'Completed clinical dispatches',
      tone: 'emerald',
    },
    {
      index: '03',
      eyebrow: 'NETWORK UNITS',
      value: String(totalRegionalUnits),
      sublabel: 'Cleared units across partner banks',
      tone: 'default',
    },
    {
      index: '04',
      eyebrow: 'FACILITY REG',
      value: profile?.registration_no || 'VERIFIED',
      sublabel: [profile?.city, profile?.state].filter(Boolean).join(', ') || 'Active',
      tone: 'default',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hospital Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75]">
            Hospital Transfusion Desk
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1D20] tracking-tight mt-0.5">
            {profile?.hospital_name || 'Hospital Workspace'}
          </h1>
          <p className="text-xs text-[#6B6E75] mt-1">
            {[profile?.address, profile?.city, profile?.state]
              .filter(Boolean)
              .join(', ')}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={fetchStockExplorer}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Stock
        </Button>
      </div>

      {/* 4-Column Hairline Ledger Strip */}
      <LedgerStrip items={ledgerItems} cols={4} />

      {/* A5 Live Stock Explorer */}
      <Card className="overflow-hidden">
        <CardHeader className="flex-col sm:flex-row sm:items-center">
          <div>
            <CardTitle>Live Stock Explorer</CardTitle>
            <p className="text-xs text-[#6B6E75] mt-0.5">
              Real-time cleared blood stock by bank, blood group, and component before ordering
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Filter stock by blood group"
              className={`${selectBaseClass} sm:w-36 h-8 text-xs`}
              value={stockBloodFilter}
              onChange={(e) => setStockBloodFilter(e.target.value)}
            >
              <option value="">All Groups</option>
              {BLOOD_TYPES.map((bt) => (
                <option key={bt} value={bt}>
                  {bt}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter stock by component type"
              className={`${selectBaseClass} sm:w-40 h-8 text-xs`}
              value={stockComponentFilter}
              onChange={(e) => setStockComponentFilter(e.target.value)}
            >
              <option value="">All Components</option>
              {COMPONENT_TYPES.map((ct) => (
                <option key={ct} value={ct}>
                  {ct}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>

        {stockError ? (
          <CardContent>
            <AlertBanner tone="warning">{stockError}</AlertBanner>
          </CardContent>
        ) : filteredExplorer.length === 0 ? (
          <CardContent>
            <EmptyState
              title="No matching stock available"
              description="No partner blood banks currently report cleared units for the selected filter."
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#F3F4F6] font-mono text-[11px] uppercase tracking-[0.06em] text-[#6B6E75]">
                  <th className="py-2.5 px-5">Blood Bank</th>
                  <th className="py-2.5 px-4">Blood Group</th>
                  <th className="py-2.5 px-4">Component</th>
                  <th className="py-2.5 px-4">Available</th>
                  <th className="py-2.5 px-5 text-right">Reserved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] text-sm">
                {filteredExplorer.map((item, idx) => (
                  <tr
                    key={`${item.blood_bank_id || 'net'}-${item.blood_type}-${item.component_type || 'wb'}-${idx}`}
                    className="hover:bg-[#F3F4F6]/50"
                  >
                    <td className="py-2.5 px-5 text-xs font-medium text-[#1C1D20]">
                      {item.blood_bank_name || 'Regional Blood Bank Network'}
                    </td>
                    <td className="py-2.5 px-4">
                      <BloodGroupTag group={item.blood_type} />
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#475569]">
                      {item.component_type || 'Whole Blood'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs font-medium text-[#059669] tabular-nums">
                      {parseFloat(item.units_available || 0).toFixed(0)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono text-xs text-[#6B6E75] tabular-nums">
                      {parseFloat(item.units_reserved || 0).toFixed(0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Main Grid: Broadcast Request Form + Submitted Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Broadcast Blood Request Form */}
        <Card>
          <CardHeader>
            <CardTitle>Broadcast Blood Request</CardTitle>
            <span className="font-mono text-[11px] text-[#6B6E75]">
              MULTI-COMPONENT
            </span>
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

              {/* Multi-row blood group + component lines */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <FieldLabel required className="mb-0">
                    Blood Group &amp; Component Rows
                  </FieldLabel>
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-[#1C1D20] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    Add Group Row
                  </button>
                </div>

                {newRequest.rows.map((row, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg border border-[#E5E5E5] bg-[#F3F4F6]/50 grid grid-cols-[90px_1fr_76px_auto] gap-2 items-center"
                  >
                    <select
                      aria-label={`Row ${idx + 1} blood group`}
                      className={`${selectBaseClass} h-9 text-xs`}
                      value={row.blood_group}
                      onChange={(e) =>
                        handleRowChange(idx, 'blood_group', e.target.value)
                      }
                    >
                      {BLOOD_TYPES.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={`Row ${idx + 1} component type`}
                      className={`${selectBaseClass} h-9 text-xs`}
                      value={row.component_type}
                      onChange={(e) =>
                        handleRowChange(idx, 'component_type', e.target.value)
                      }
                    >
                      {COMPONENT_TYPES.map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>

                    <input
                      aria-label={`Row ${idx + 1} units required`}
                      type="number"
                      min={1}
                      max={50}
                      step={1}
                      className={`${inputBaseClass} h-9 text-xs font-mono tabular-nums`}
                      value={row.units_required}
                      onChange={(e) =>
                        handleRowChange(idx, 'units_required', e.target.value)
                      }
                      required
                    />

                    {newRequest.rows.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(idx)}
                        aria-label={`Remove row ${idx + 1}`}
                        className="p-1.5 rounded text-[#6B6E75] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <span className="w-6" />
                    )}
                  </div>
                ))}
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
                <FieldLabel htmlFor="req-diagnosis" required>
                  Clinical Diagnosis
                </FieldLabel>
                <input
                  id="req-diagnosis"
                  type="text"
                  className={inputBaseClass}
                  placeholder="e.g. Post-operative hemorrhage, Severe anemia"
                  value={newRequest.diagnosis}
                  onChange={(e) =>
                    setNewRequest({ ...newRequest, diagnosis: e.target.value })
                  }
                  required
                />
              </div>

              <div>
                <FieldLabel htmlFor="req-notes" required>
                  Cross-Match &amp; Ward Notes
                </FieldLabel>
                <textarea
                  id="req-notes"
                  rows={2}
                  className={textareaBaseClass}
                  placeholder="Ward location, cross-match instructions, or transport notes..."
                  value={newRequest.notes}
                  onChange={(e) =>
                    setNewRequest({ ...newRequest, notes: e.target.value })
                  }
                  required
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
                    min={todayIso}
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
            <CardTitle>Submitted Requests</CardTitle>
            <span className="font-mono text-[11px] text-[#6B6E75] tabular-nums">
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
                const canCancel =
                  req.status === 'pending' || req.status === 'partially_fulfilled';
                const isActive =
                  req.status === 'pending' || req.status === 'partially_fulfilled';
                const sla = formatCountdown(req.required_by, nowMs);

                return (
                  <div
                    key={req.id}
                    className="p-4 rounded-xl bg-white border border-[#E5E5E5] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <BloodGroupTag group={req.blood_group} />
                        <span className="text-xs font-medium text-[#1C1D20]">
                          {req.component_type || 'Whole Blood'}
                        </span>
                        <span className="font-mono text-xs text-[#6B6E75] tabular-nums">
                          &times; {req.units_required}u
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
                            <strong className="text-[#1C1D20]">
                              {req.patient_name}
                            </strong>
                          </p>
                        )}
                        {req.diagnosis && <p>Diagnosis: {req.diagnosis}</p>}
                        {req.notes && (
                          <p className="text-[#6B6E75]">Notes: {req.notes}</p>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#E5E5E5] text-xs">
                      <span className="font-mono text-[#475569] tabular-nums">
                        Fulfilled:{' '}
                        <strong className="text-[#1C1D20]">
                          {req.units_fulfilled || 0} / {req.units_required}
                        </strong>
                      </span>
                      <span
                        className={[
                          'inline-flex items-center gap-1 font-mono text-[11px] tabular-nums',
                          isActive && sla.expired
                            ? 'text-[#DC2626]'
                            : isActive && sla.urgent
                              ? 'text-[#D97706]'
                              : 'text-[#6B6E75]',
                        ].join(' ')}
                      >
                        <Clock className="h-3 w-3" />
                        {isActive ? sla.label : formatClinicalDateTime(req.required_by)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => handleOpenTraceability(req)}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Dispatch Log
                      </Button>

                      {canCancel && (
                        <Button
                          variant="dangerOutline"
                          size="xs"
                          onClick={() => setCancelTarget(req)}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel Request
                        </Button>
                      )}
                    </div>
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
            ? `Cancel ${cancelTarget.blood_group} (${cancelTarget.component_type || 'Whole Blood'}) request for ${cancelTarget.units_required} unit(s)?`
            : ''
        }
      >
        <p className="text-xs text-[#475569] leading-relaxed">
          Cancelling stops blood bank staff from dispatching further units for this request and releases any un-dispatched reservations. Units already dispatched remain recorded.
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

      {/* Dispatch Traceability Drawer */}
      {traceTarget && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#1C1D20]/45 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Dispatch Traceability Log"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTraceTarget(null);
          }}
        >
          <div className="w-full max-w-md bg-[#1C1D20] text-white h-full border-l border-[#2E3036] shadow-[var(--shadow-elevated)] flex flex-col">
            <div className="px-6 py-5 border-b border-[#2E3036] flex items-center justify-between gap-3">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6B6E75]">
                  Dispatch Traceability // REQ #{traceTarget.id}
                </span>
                <h2 className="font-display text-base font-semibold text-white mt-0.5">
                  {traceTarget.blood_group} · {traceTarget.component_type || 'Whole Blood'}
                </h2>
                <p className="text-xs text-[#9CA3AF] mt-0.5">
                  Patient: {traceTarget.patient_name || 'N/A'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTraceTarget(null)}
                aria-label="Close traceability drawer"
                className="p-2 rounded-full border border-[#2E3036] text-white/70 hover:text-white hover:border-white/30 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#2E3036]">
              {traceLoading ? (
                <div className="p-8 text-center font-mono text-xs text-[#6B6E75]">
                  Loading dispatch records...
                </div>
              ) : dispatches.length === 0 ? (
                <div className="p-10 text-center">
                  <FileText className="h-5 w-5 text-[#6B6E75] mx-auto mb-3" />
                  <p className="text-sm font-medium text-white">No dispatches yet</p>
                  <p className="text-xs text-[#6B6E75] mt-1">
                    Batch IDs, blood bank origin, and dispatch timestamps will appear here once fulfilled.
                  </p>
                </div>
              ) : (
                dispatches.map((d, idx) => (
                  <div key={d.id || idx} className="px-6 py-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-white font-medium">
                        {String(idx + 1).padStart(2, '0')} / Batch #{d.inventory_id}
                      </span>
                      <span className="font-mono text-xs text-[#059669]">
                        {d.units_dispatched} unit(s)
                      </span>
                    </div>
                    <p className="text-xs text-[#9CA3AF]">
                      {d.blood_bank_name || 'Partner Blood Bank'} ·{' '}
                      {d.component_type || traceTarget.component_type || 'Whole Blood'}
                    </p>
                    <p className="font-mono text-[10px] text-[#6B6E75] tabular-nums">
                      {formatClinicalDateTime(d.created_at || d.dispatched_at)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

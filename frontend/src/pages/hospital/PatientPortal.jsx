import { useState } from 'react';
import { Pill, Plus, Search, Stethoscope, Trash2, User } from 'lucide-react';
import * as donorAPI from '../../api/donor';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import StatusBadge from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/ToastProvider';
import {
  AlertBanner,
  FieldLabel,
  inputBaseClass,
  textareaBaseClass,
} from '../../components/ui/FormControls';

const EMPTY_RX = {
  medicine_name: '',
  dosage: '',
  duration: '',
  instructions: '',
};

export default function PatientPortal() {
  const toast = useToast();

  const [query, setQuery] = useState('');
  const [donor, setDonor] = useState(null);
  const [visits, setVisits] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  // Visit Form
  const [doctorName, setDoctorName] = useState('');
  const [diagnosisNotes, setDiagnosisNotes] = useState('');
  const [prescriptions, setPrescriptions] = useState([{ ...EMPTY_RX }]);
  const [submitting, setSubmitting] = useState(false);

  const loadVisits = async (donorId) => {
    try {
      const res = await donorAPI.getVisits(donorId);
      setVisits(res.visits || []);
    } catch {
      setVisits([]);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;

    setSearching(true);
    setSearchError('');
    try {
      const data = await donorAPI.lookupDonor(q);
      setDonor(data.donor);
      await loadVisits(data.donor.id);
    } catch (err) {
      setDonor(null);
      setVisits([]);
      setSearchError(
        err.response?.data?.error ||
          'No patient found matching that ABHA ID or email address.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handleAddRx = () => {
    setPrescriptions((prev) => [...prev, { ...EMPTY_RX }]);
  };

  const handleRemoveRx = (index) => {
    setPrescriptions((prev) =>
      prev.length <= 1 ? [{ ...EMPTY_RX }] : prev.filter((_, i) => i !== index)
    );
  };

  const handleRxChange = (index, field, value) => {
    setPrescriptions((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  };

  const handleSubmitVisit = async (e) => {
    e.preventDefault();
    if (!donor) return;

    setSubmitting(true);
    try {
      await donorAPI.addVisit(donor.id, {
        doctor_name: doctorName.trim(),
        diagnosis_notes: diagnosisNotes.trim(),
        prescriptions: prescriptions.filter((p) => p.medicine_name.trim() !== ''),
      });
      toast.success('Medical visit and prescriptions logged to Health Passport.');
      setDoctorName('');
      setDiagnosisNotes('');
      setPrescriptions([{ ...EMPTY_RX }]);
      await loadVisits(donor.id);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to log medical visit.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
          Patient Medical Portal
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Look up a patient by exact ABHA Health ID or Email to view clinical history and log visits
        </p>
      </div>

      {/* Clinical Lookup Bar */}
      <Card className="p-4 sm:p-5">
        <form
          onSubmit={handleSearch}
          className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
        >
          <div className="flex-1">
            <FieldLabel htmlFor="patient-lookup" required>
              Patient ABHA Health ID or Email
            </FieldLabel>
            <div className="relative">
              <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="patient-lookup"
                type="text"
                className={`${inputBaseClass} pl-9`}
                placeholder="e.g. 12-3456-7890-1234 or patient@email.com"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                required
              />
            </div>
          </div>
          <Button type="submit" variant="primary" loading={searching}>
            {searching ? 'Looking up...' : 'Lookup Patient'}
          </Button>
        </form>

        {searchError && (
          <AlertBanner tone="error" className="mt-4">
            {searchError}
          </AlertBanner>
        )}
      </Card>

      {donor && (
        <div className="space-y-6">
          {/* Patient Clinical Header */}
          <Card className="p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-11 w-11 rounded-xl bg-[#FEF2F2] border border-red-200 text-[#DC2626] flex items-center justify-center shrink-0">
                  <User className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-[#0F172A] truncate">
                      {donor.full_name}
                    </h2>
                    <StatusBadge status={donor.status} />
                  </div>
                  <p className="text-xs text-[#64748B] truncate">
                    {[
                      donor.abha_id ? `ABHA ${donor.abha_id}` : null,
                      `Donor #${donor.id}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>

              <div className="px-4 py-2 rounded-lg bg-[#FEF2F2] border border-red-200 self-start sm:self-center">
                <span className="text-[10px] uppercase tracking-wider text-[#64748B] block">
                  Blood Type
                </span>
                <span className="text-lg font-bold text-[#DC2626]">
                  {donor.blood_type}
                </span>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Log New Visit Form */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Stethoscope className="h-4 w-4 text-[#DC2626]" />
                  <CardTitle>Log Doctor Visit &amp; Prescriptions</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmitVisit} className="space-y-4">
                  <div>
                    <FieldLabel htmlFor="visit-doctor" required>
                      Attending Physician
                    </FieldLabel>
                    <input
                      id="visit-doctor"
                      type="text"
                      className={inputBaseClass}
                      placeholder="Dr. Kavita Sharma"
                      value={doctorName}
                      onChange={(e) => setDoctorName(e.target.value)}
                      required
                    />
                  </div>

                  <div>
                    <FieldLabel htmlFor="visit-diagnosis">
                      Diagnosis &amp; Clinical Notes
                    </FieldLabel>
                    <textarea
                      id="visit-diagnosis"
                      rows={3}
                      className={textareaBaseClass}
                      placeholder="Clinical observations, vitals, follow-up plan..."
                      value={diagnosisNotes}
                      onChange={(e) => setDiagnosisNotes(e.target.value)}
                    />
                  </div>

                  <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                        <Pill className="h-3.5 w-3.5 text-[#059669]" />
                        Prescriptions
                      </span>
                      <Button
                        variant="secondary"
                        size="xs"
                        onClick={handleAddRx}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Medicine
                      </Button>
                    </div>

                    {prescriptions.map((rx, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium text-[#64748B]">
                            Medication #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveRx(idx)}
                            aria-label={`Remove medication ${idx + 1}`}
                            className="inline-flex items-center gap-1 text-[11px] text-[#E11D48] hover:underline cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            className={inputBaseClass}
                            placeholder="Medicine name"
                            value={rx.medicine_name}
                            onChange={(e) =>
                              handleRxChange(idx, 'medicine_name', e.target.value)
                            }
                          />
                          <input
                            type="text"
                            className={inputBaseClass}
                            placeholder="Dosage (e.g. 500mg)"
                            value={rx.dosage}
                            onChange={(e) =>
                              handleRxChange(idx, 'dosage', e.target.value)
                            }
                          />
                          <input
                            type="text"
                            className={inputBaseClass}
                            placeholder="Duration (e.g. 5 days)"
                            value={rx.duration}
                            onChange={(e) =>
                              handleRxChange(idx, 'duration', e.target.value)
                            }
                          />
                          <input
                            type="text"
                            className={inputBaseClass}
                            placeholder="Instructions"
                            value={rx.instructions}
                            onChange={(e) =>
                              handleRxChange(idx, 'instructions', e.target.value)
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    fullWidth
                    loading={submitting}
                  >
                    {submitting ? 'Saving visit...' : 'Save Visit & Prescriptions'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Past Visits & Prescriptions */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Stethoscope className="h-4 w-4 text-[#0284C7]" />
                  <CardTitle>Past Doctor Visits</CardTitle>
                </div>
                <span className="text-xs text-[#64748B] tabular-nums">
                  {visits.length} recorded
                </span>
              </CardHeader>
              <CardContent className="space-y-3">
                {visits.length === 0 ? (
                  <EmptyState
                    icon={Stethoscope}
                    title="No prior visits"
                    description="Logged consultations and prescriptions for this patient will appear here."
                  />
                ) : (
                  visits.map((v, idx) => (
                    <div
                      key={v.id || idx}
                      className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0F172A]">
                          {v.hospital_name ? `${v.hospital_name} · ` : ''}
                          Dr. {v.doctor_name}
                        </span>
                        <span className="text-[11px] text-[#64748B] tabular-nums">
                          {new Date(v.visit_date || v.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      {v.diagnosis_notes && (
                        <p className="text-xs text-[#475569] leading-relaxed">
                          {v.diagnosis_notes}
                        </p>
                      )}
                      {Array.isArray(v.prescriptions) && v.prescriptions.length > 0 && (
                        <div className="pt-2 border-t border-[#E2E8F0] space-y-1.5">
                          {v.prescriptions.map((rx, rIdx) => (
                            <div
                              key={rx.id || rIdx}
                              className="text-xs text-[#0F172A] flex flex-wrap items-center gap-1.5"
                            >
                              <Pill className="h-3 w-3 text-[#059669] shrink-0" />
                              <span className="font-medium">{rx.medicine_name}</span>
                              {(rx.dosage || rx.duration) && (
                                <span className="text-[#64748B]">
                                  ({[rx.dosage, rx.duration].filter(Boolean).join(', ')})
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

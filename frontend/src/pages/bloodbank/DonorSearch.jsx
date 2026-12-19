import { useState, useEffect, useCallback } from 'react';
import { Check, Search, UserCheck, X } from 'lucide-react';
import * as donorAPI from '../../api/donor';
import { BLOOD_TYPES } from '../../utils/roles';
import { formatClinicalDate } from '../../utils/date';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import StatusBadge, { BloodGroupTag } from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastProvider';
import {
  FieldLabel,
  inputBaseClass,
  selectBaseClass,
  textareaBaseClass,
} from '../../components/ui/FormControls';

const DEFERRAL_DURATIONS = [
  { value: '7', label: '7 Days — Short-term illness / medication' },
  { value: '14', label: '14 Days — Minor infection / recovery' },
  { value: '56', label: '56 Days — Standard post-collection interval' },
  { value: '90', label: '90 Days — Extended clinical observation' },
  { value: 'permanent', label: 'Permanent — Indefinite medical deferral' },
];

function DonorInspector({
  donor,
  eligibility,
  staffNotes,
  setStaffNotes,
  actionLoading,
  notesLoading,
  onApprove,
  onOpenDefer,
  onSaveNotes,
  onClose,
}) {
  if (!donor) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-base font-semibold text-[#1C1D20] truncate">
            {donor.full_name}
          </h3>
          <p className="font-mono text-xs text-[#6B6E75] truncate">
            {donor.email}
            {donor.abha_id ? ` · ${donor.abha_id}` : ''}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close donor inspector"
            className="p-1.5 rounded-lg text-[#6B6E75] hover:text-[#1C1D20] hover:bg-[#F3F4F6] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-[#F3F4F6] border border-[#E5E5E5]">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B6E75]">
            Blood Group
          </span>
          <div className="mt-1">
            <BloodGroupTag group={donor.blood_type} />
          </div>
        </div>
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B6E75]">
            Status
          </span>
          <div className="mt-1">
            <StatusBadge status={donor.status} />
          </div>
        </div>
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B6E75]">
            Donations
          </span>
          <div className="font-mono text-sm font-medium text-[#1C1D20] mt-0.5 tabular-nums">
            {donor.total_donations || 0}
          </div>
        </div>
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B6E75]">
            Eligibility
          </span>
          <div className="mt-1">
            {eligibility ? (
              <StatusBadge
                status={eligibility.eligible ? 'eligible' : 'warning'}
                label={
                  eligibility.eligible
                    ? 'Eligible'
                    : eligibility.reason === 'deferred'
                      ? 'Deferred'
                      : `${eligibility.daysRemaining ?? '—'}d wait`
                }
              />
            ) : (
              <span className="text-xs text-[#6B6E75]">—</span>
            )}
          </div>
        </div>
        {donor.deferral_until && (
          <div className="col-span-2 pt-2 border-t border-[#E5E5E5]">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B6E75]">
              Deferred Until:{' '}
            </span>
            <span className="font-mono text-xs text-[#DC2626]">
              {formatClinicalDate(donor.deferral_until)}
            </span>
          </div>
        )}
      </div>

      {/* Eligibility Actions */}
      <div className="flex flex-wrap gap-2">
        {donor.status !== 'eligible' && (
          <Button
            variant="success"
            size="sm"
            onClick={onApprove}
            loading={actionLoading}
          >
            <Check className="h-3.5 w-3.5" />
            Approve Donor
          </Button>
        )}
        {donor.status !== 'deferred' && (
          <Button
            variant="dangerOutline"
            size="sm"
            onClick={onOpenDefer}
            disabled={actionLoading}
          >
            Defer Donor
          </Button>
        )}
      </div>

      {/* Internal Staff Notes */}
      <div className="pt-3 border-t border-[#E5E5E5]">
        <FieldLabel htmlFor="inspector-staff-notes">
          Internal Staff Notes (Hidden from donor)
        </FieldLabel>
        <textarea
          id="inspector-staff-notes"
          rows={3}
          className={textareaBaseClass}
          value={staffNotes}
          onChange={(e) => setStaffNotes(e.target.value)}
          placeholder="Clinical screening observations..."
        />
        <div className="mt-2.5 flex justify-end">
          <Button
            variant="secondary"
            size="sm"
            onClick={onSaveNotes}
            loading={notesLoading}
          >
            Save Notes
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function DonorSearch() {
  const toast = useToast();

  const [donors, setDonors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [bloodFilter, setBloodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [selectedDonor, setSelectedDonor] = useState(null);
  const [eligibility, setEligibility] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [notesLoading, setNotesLoading] = useState(false);
  const [staffNotes, setStaffNotes] = useState('');

  // Defer modal
  const [deferModalOpen, setDeferModalOpen] = useState(false);
  const [deferralDuration, setDeferralDuration] = useState('14');
  const [deferralReason, setDeferralReason] = useState('');
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(max-width: 1023px)');
    const update = () => setIsMobileViewport(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const fetchDonors = useCallback(async () => {
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (bloodFilter) params.blood_type = bloodFilter;
      if (statusFilter) params.status = statusFilter;

      const res = await donorAPI.listDonors(params);
      const list = res.donors || [];
      setDonors(list);
      return list;
    } catch {
      toast.error('Failed to load donors.');
      return null;
    } finally {
      setLoading(false);
    }
  }, [search, bloodFilter, statusFilter, toast]);

  useEffect(() => {
    fetchDonors();
  }, [fetchDonors]);

  const selectDonor = async (donor) => {
    setSelectedDonor(donor);
    setStaffNotes(donor.staff_notes || '');
    setDeferralReason('');
    setDeferralDuration('14');
    try {
      const elig = await donorAPI.checkEligibility(donor.id);
      setEligibility(elig);
    } catch {
      setEligibility(null);
    }
  };

  const handleApprove = async () => {
    if (!selectedDonor) return;
    setActionLoading(true);
    try {
      await donorAPI.approveDonor(selectedDonor.id);
      toast.success(`${selectedDonor.full_name} approved for donations.`);
      await fetchDonors();
      setSelectedDonor(null);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to approve donor.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmDefer = async (e) => {
    e.preventDefault();
    if (!selectedDonor || !deferralReason.trim()) return;
    setActionLoading(true);
    try {
      const payload = {
        deferral_reason: deferralReason.trim(),
      };
      if (deferralDuration !== 'permanent') {
        payload.deferral_days = parseInt(deferralDuration, 10);
      }

      await donorAPI.deferDonor(selectedDonor.id, payload);
      toast.info(`${selectedDonor.full_name} has been deferred.`);
      setDeferModalOpen(false);
      setDeferralReason('');
      await fetchDonors();
      setSelectedDonor(null);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to defer donor.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedDonor) return;
    setNotesLoading(true);
    try {
      const res = await donorAPI.updateNotes(selectedDonor.id, {
        staff_notes: staffNotes,
      });
      toast.success('Internal staff notes saved.');
      const updated = res?.donor
        ? { ...selectedDonor, ...res.donor }
        : { ...selectedDonor, staff_notes: staffNotes };
      setSelectedDonor(updated);
      setStaffNotes(updated.staff_notes || '');
      await fetchDonors();
    } catch {
      toast.error('Failed to save staff notes.');
    } finally {
      setNotesLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75]">
          Clinical Registry
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1D20] tracking-tight mt-0.5">
          Donor Registry
        </h1>
        <p className="text-xs text-[#6B6E75] mt-1">
          Search registered donors, verify clinical eligibility, and manage temporary or permanent deferrals
        </p>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-[#6B6E75] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className={`${inputBaseClass} pl-9`}
              placeholder="Search by name, email, or ABHA..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            aria-label="Filter by blood type"
            className={selectBaseClass}
            value={bloodFilter}
            onChange={(e) => setBloodFilter(e.target.value)}
          >
            <option value="">All Blood Types</option>
            {BLOOD_TYPES.map((bt) => (
              <option key={bt} value={bt}>
                {bt}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            className={selectBaseClass}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="pending_review">Pending Review</option>
            <option value="eligible">Eligible</option>
            <option value="deferred">Deferred</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </Card>

      {/* Main Content + Desktop Inspector */}
      <div
        className={[
          'grid grid-cols-1 gap-6 items-start',
          selectedDonor ? 'lg:grid-cols-[1fr_380px]' : '',
        ].join(' ')}
      >
        <Card className="overflow-hidden">
          {loading ? (
            <div className="p-8 text-center font-mono text-xs text-[#6B6E75]">
              Loading donor registry...
            </div>
          ) : donors.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title="No matching donors"
              description="Try adjusting your search term or status filters."
            />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E5E5] bg-[#F3F4F6] font-mono text-[11px] uppercase tracking-[0.06em] text-[#6B6E75]">
                      <th className="py-3 px-5">Donor</th>
                      <th className="py-3 px-4">Blood Type</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Donations</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E5E5] text-sm">
                    {donors.map((d) => {
                      const isSelected = selectedDonor?.id === d.id;
                      return (
                        <tr
                          key={d.id}
                          className={
                            isSelected ? 'bg-[#F3F4F6]' : 'hover:bg-[#F3F4F6]/50'
                          }
                        >
                          <td className="py-3 px-5">
                            <div className="font-medium text-[#1C1D20]">
                              {d.full_name}
                            </div>
                            <div className="font-mono text-[11px] text-[#6B6E75]">
                              {d.email}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <BloodGroupTag group={d.blood_type} />
                          </td>
                          <td className="py-3 px-4">
                            <StatusBadge status={d.status} />
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#1C1D20] tabular-nums">
                            {d.total_donations || 0}
                          </td>
                          <td className="py-3 px-5 text-right">
                            <Button
                              variant={isSelected ? 'dark' : 'secondary'}
                              size="xs"
                              onClick={() => selectDonor(d)}
                            >
                              {isSelected ? 'Inspecting' : 'Review'}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List */}
              <div className="md:hidden divide-y divide-[#E5E5E5]">
                {donors.map((d) => (
                  <div
                    key={d.id}
                    className="p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <BloodGroupTag group={d.blood_type} />
                        <span className="font-medium text-sm text-[#1C1D20] truncate">
                          {d.full_name}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-[#6B6E75] truncate mt-1">
                        {d.email}
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <StatusBadge status={d.status} />
                        <span className="font-mono text-[11px] text-[#6B6E75] tabular-nums">
                          {d.total_donations || 0} units
                        </span>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => selectDonor(d)}
                    >
                      Review
                    </Button>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>

        {/* Desktop Side Panel */}
        {selectedDonor && (
          <Card className="hidden lg:block p-5 sticky top-20">
            <DonorInspector
              donor={selectedDonor}
              eligibility={eligibility}
              staffNotes={staffNotes}
              setStaffNotes={setStaffNotes}
              actionLoading={actionLoading}
              notesLoading={notesLoading}
              onApprove={handleApprove}
              onOpenDefer={() => setDeferModalOpen(true)}
              onSaveNotes={handleSaveNotes}
              onClose={() => setSelectedDonor(null)}
            />
          </Card>
        )}
      </div>

      {/* Mobile/Tablet Inspector Modal (< lg) */}
      <Modal
        open={Boolean(selectedDonor) && isMobileViewport}
        onClose={() => {
          if (!deferModalOpen) setSelectedDonor(null);
        }}
        title="Donor Clinical Review"
      >
        <DonorInspector
          donor={selectedDonor}
          eligibility={eligibility}
          staffNotes={staffNotes}
          setStaffNotes={setStaffNotes}
          actionLoading={actionLoading}
          notesLoading={notesLoading}
          onApprove={handleApprove}
          onOpenDefer={() => setDeferModalOpen(true)}
          onSaveNotes={handleSaveNotes}
        />
      </Modal>

      {/* Deferral Reason Modal */}
      <Modal
        open={deferModalOpen}
        onClose={() => setDeferModalOpen(false)}
        title="Defer Donor Eligibility"
        description={
          selectedDonor
            ? `Specify deferral duration and clinical reason for ${selectedDonor.full_name}`
            : ''
        }
      >
        <form onSubmit={handleConfirmDefer} className="space-y-4">
          <div>
            <FieldLabel htmlFor="defer-duration" required>
              Deferral Duration
            </FieldLabel>
            <select
              id="defer-duration"
              className={selectBaseClass}
              value={deferralDuration}
              onChange={(e) => setDeferralDuration(e.target.value)}
            >
              {DEFERRAL_DURATIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <FieldLabel htmlFor="defer-reason" required>
              Deferral Reason
            </FieldLabel>
            <textarea
              id="defer-reason"
              rows={3}
              className={textareaBaseClass}
              placeholder="e.g. Hemoglobin below minimum threshold, recent surgery, medication deferral..."
              value={deferralReason}
              onChange={(e) => setDeferralReason(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setDeferModalOpen(false)}
              disabled={actionLoading}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={actionLoading}>
              Confirm Deferral
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

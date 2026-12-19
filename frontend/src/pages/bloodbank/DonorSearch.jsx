import { useState, useEffect, useCallback } from 'react';
import { Check, Search, Star, UserCheck, X } from 'lucide-react';
import * as donorAPI from '../../api/donor';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import StatusBadge from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastProvider';
import {
  FieldLabel,
  inputBaseClass,
  selectBaseClass,
  textareaBaseClass,
} from '../../components/ui/FormControls';

const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

function DonorInspector({
  donor,
  eligibility,
  rating,
  staffNotes,
  setStaffNotes,
  actionLoading,
  onRate,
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
          <h3 className="text-base font-semibold text-[#0F172A] truncate">
            {donor.full_name}
          </h3>
          <p className="text-xs text-[#64748B] truncate">{donor.email}</p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close donor inspector"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
        <div>
          <span className="text-[11px] uppercase tracking-wider text-[#64748B]">
            Blood Group
          </span>
          <div className="text-lg font-bold text-[#DC2626] mt-0.5">
            {donor.blood_type}
          </div>
        </div>
        <div>
          <span className="text-[11px] uppercase tracking-wider text-[#64748B]">
            Status
          </span>
          <div className="mt-1">
            <StatusBadge status={donor.status} />
          </div>
        </div>
        <div>
          <span className="text-[11px] uppercase tracking-wider text-[#64748B]">
            Donations
          </span>
          <div className="text-sm font-semibold text-[#0F172A] mt-0.5 tabular-nums">
            {donor.total_donations || 0}
          </div>
        </div>
        <div>
          <span className="text-[11px] uppercase tracking-wider text-[#64748B]">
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
              <span className="text-xs text-[#64748B]">—</span>
            )}
          </div>
        </div>
      </div>

      {/* Staff Rating */}
      <div>
        <FieldLabel>Donor Reliability Rating</FieldLabel>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((star) => {
            const active = star <= rating;
            return (
              <button
                key={star}
                type="button"
                onClick={() => onRate(star)}
                aria-label={`Rate ${star} out of 5 stars`}
                className="p-1 rounded hover:bg-[#F1F5F9] cursor-pointer"
              >
                <Star
                  className={[
                    'h-4 w-4 transition-colors',
                    active
                      ? 'fill-[#D97706] text-[#D97706]'
                      : 'text-slate-300',
                  ].join(' ')}
                />
              </button>
            );
          })}
        </div>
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
      <div className="pt-2 border-t border-[#E2E8F0]">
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
        <div className="mt-2 flex justify-end">
          <Button variant="secondary" size="sm" onClick={onSaveNotes}>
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
  const [staffNotes, setStaffNotes] = useState('');
  const [rating, setRating] = useState(0);

  // Defer modal
  const [deferModalOpen, setDeferModalOpen] = useState(false);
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
      setDonors(res.donors || []);
    } catch {
      toast.error('Failed to load donors.');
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
    setRating(donor.staff_rating || 0);
    setDeferralReason('');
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
      await donorAPI.deferDonor(selectedDonor.id, {
        deferral_reason: deferralReason.trim(),
      });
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
    try {
      await donorAPI.updateNotes(selectedDonor.id, { staff_notes: staffNotes });
      toast.success('Internal staff notes saved.');
      fetchDonors();
    } catch {
      toast.error('Failed to save staff notes.');
    }
  };

  const handleRate = async (val) => {
    if (!selectedDonor) return;
    setRating(val);
    try {
      await donorAPI.rateDonor(selectedDonor.id, val);
      toast.success(`Updated donor rating to ${val}/5.`);
      fetchDonors();
    } catch {
      toast.error('Failed to update donor rating.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
          Donor Registry
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Search registered donors, verify clinical eligibility, and manage deferrals
        </p>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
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
            <div className="p-8 text-center text-xs text-[#64748B]">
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
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      <th className="py-3 px-5">Donor</th>
                      <th className="py-3 px-4">Blood Type</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Donations</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-sm">
                    {donors.map((d) => {
                      const isSelected = selectedDonor?.id === d.id;
                      return (
                        <tr
                          key={d.id}
                          className={
                            isSelected ? 'bg-[#FEF2F2]/60' : 'hover:bg-[#F8FAFC]'
                          }
                        >
                          <td className="py-3 px-5">
                            <div className="font-medium text-[#0F172A]">
                              {d.full_name}
                            </div>
                            <div className="text-xs text-[#64748B]">{d.email}</div>
                          </td>
                          <td className="py-3 px-4 font-bold text-[#DC2626]">
                            {d.blood_type}
                          </td>
                          <td className="py-3 px-4">
                            <StatusBadge status={d.status} />
                          </td>
                          <td className="py-3 px-4 tabular-nums">
                            <span className="font-medium text-[#0F172A]">
                              {d.total_donations || 0}
                            </span>
                            {d.staff_rating ? (
                              <span className="ml-2 inline-flex items-center gap-0.5 text-xs text-[#D97706]">
                                <Star className="h-3 w-3 fill-[#D97706]" />
                                {d.staff_rating}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-3 px-5 text-right">
                            <Button
                              variant={isSelected ? 'primary' : 'secondary'}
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
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {donors.map((d) => (
                  <div
                    key={d.id}
                    className="p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#DC2626]">
                          {d.blood_type}
                        </span>
                        <span className="font-medium text-sm text-[#0F172A] truncate">
                          {d.full_name}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] truncate mt-0.5">
                        {d.email}
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <StatusBadge status={d.status} />
                        <span className="text-xs text-[#64748B] tabular-nums">
                          {d.total_donations || 0} donations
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
              rating={rating}
              staffNotes={staffNotes}
              setStaffNotes={setStaffNotes}
              actionLoading={actionLoading}
              onRate={handleRate}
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
        onClose={() => setSelectedDonor(null)}
        title="Donor Clinical Review"
      >
        <DonorInspector
          donor={selectedDonor}
          eligibility={eligibility}
          rating={rating}
          staffNotes={staffNotes}
          setStaffNotes={setStaffNotes}
          actionLoading={actionLoading}
          onRate={handleRate}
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
            ? `Specify clinical reason for deferring ${selectedDonor.full_name}`
            : ''
        }
      >
        <form onSubmit={handleConfirmDefer} className="space-y-4">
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

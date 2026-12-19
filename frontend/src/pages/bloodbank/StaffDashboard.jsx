import { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  AlertTriangle,
  Droplet,
  Plus,
  Users,
  ClipboardList,
} from 'lucide-react';
import * as donorAPI from '../../api/donor';
import * as donationAPI from '../../api/donation';
import * as inventoryAPI from '../../api/inventory';
import * as requestAPI from '../../api/request';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import StatCard from '../../components/ui/StatCard';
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

export default function StaffDashboard() {
  const toast = useToast();

  const [availability, setAvailability] = useState([]);
  const [recentDonations, setRecentDonations] = useState([]);
  const [eligibleDonors, setEligibleDonors] = useState([]);
  const [expiringCount, setExpiringCount] = useState(0);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // Record donation modal
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [donorId, setDonorId] = useState('');
  const [donationUnits, setDonationUnits] = useState('1');
  const [donationType, setDonationType] = useState('voluntary');
  const [hemoglobin, setHemoglobin] = useState('');
  const [notes, setNotes] = useState('');
  const [recordLoading, setRecordLoading] = useState(false);
  const [recordError, setRecordError] = useState('');

  const fetchDashboard = useCallback(async () => {
    try {
      const [availRes, donationsRes, expiringRes, requestsRes, donorsRes] =
        await Promise.allSettled([
          inventoryAPI.getAvailability(),
          donationAPI.list({ limit: 8 }),
          inventoryAPI.getExpiring(),
          requestAPI.getAllRequests(),
          donorAPI.listDonors(),
        ]);

      if (availRes.status === 'fulfilled') {
        setAvailability(availRes.value.availability || []);
      }
      if (donationsRes.status === 'fulfilled') {
        setRecentDonations(donationsRes.value.donations || []);
      }
      if (expiringRes.status === 'fulfilled') {
        const list = expiringRes.value.expiring || [];
        setExpiringCount(expiringRes.value.count ?? list.length);
      }
      if (requestsRes.status === 'fulfilled') {
        const reqs = requestsRes.value.requests || [];
        setPendingRequestsCount(
          reqs.filter((r) => r.status === 'pending' || r.status === 'partially_fulfilled')
            .length
        );
      }
      if (donorsRes.status === 'fulfilled') {
        const allDonors = donorsRes.value.donors || [];
        setEligibleDonors(allDonors.filter((d) => d.status === 'eligible'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleOpenRecordModal = async () => {
    setRecordError('');
    setShowRecordModal(true);
    try {
      const res = await donorAPI.listDonors();
      const fullList = res.donors || [];
      setEligibleDonors(fullList.filter((d) => d.status === 'eligible'));
    } catch {
      toast.error('Failed to refresh eligible donors list.');
    }
  };

  const handleRecordDonation = async (e) => {
    e.preventDefault();
    setRecordError('');

    const parsedUnits = parseInt(donationUnits, 10);
    if (!Number.isInteger(parsedUnits) || parsedUnits < 1 || parsedUnits > 5) {
      setRecordError('Units must be a whole number between 1 and 5.');
      return;
    }

    setRecordLoading(true);
    try {
      await donationAPI.record({
        donor_id: parseInt(donorId, 10),
        units: parsedUnits,
        donation_type: donationType,
        hemoglobin_reading: hemoglobin ? parseFloat(hemoglobin) : null,
        staff_notes: notes.trim() || null,
      });

      toast.success('Donation recorded and inventory updated.');
      setShowRecordModal(false);
      setDonorId('');
      setDonationUnits('1');
      setHemoglobin('');
      setNotes('');
      fetchDashboard();
    } catch (err) {
      setRecordError(err.response?.data?.error || 'Failed to record donation.');
    } finally {
      setRecordLoading(false);
    }
  };

  const totalUnits = availability.reduce(
    (sum, a) => sum + parseFloat(a.units_available || 0),
    0
  );
  const availExpiring = availability.reduce(
    (sum, a) => sum + parseInt(a.expiring_soon || 0, 10),
    0
  );
  const displayedExpiring = Math.max(expiringCount, availExpiring);
  const selectedDonor = eligibleDonors.find((d) => String(d.id) === String(donorId));
  const isMale = selectedDonor?.gender?.toLowerCase() === 'male';
  const minHb = isMale ? '13.0' : '12.5';

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl bg-white border border-[#E2E8F0] animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
          <div className="h-72 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            Blood Bank Operations
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Real-time stock availability, collections, and hospital fulfillment queue
          </p>
        </div>
        <Button variant="primary" onClick={handleOpenRecordModal}>
          <Plus className="h-4 w-4" />
          Record Donation
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Units Available"
          value={totalUnits}
          sublabel={`${availability.length} blood groups stocked`}
          icon={Droplet}
          tone="crimson"
        />
        <StatCard
          label="Active Requests"
          value={pendingRequestsCount}
          sublabel="Pending hospital dispatches"
          icon={ClipboardList}
          tone={pendingRequestsCount > 0 ? 'info' : 'slate'}
        />
        <StatCard
          label="Expiring in 7 Days"
          value={displayedExpiring}
          sublabel="Requires FIFO dispatch or review"
          icon={AlertTriangle}
          tone={displayedExpiring > 0 ? 'amber' : 'emerald'}
        />
        <StatCard
          label="Eligible Donors"
          value={eligibleDonors.length}
          sublabel="Cleared for collection"
          icon={Users}
          tone="emerald"
        />
      </div>

      {/* Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#DC2626]" />
              <CardTitle>Inventory by Blood Type</CardTitle>
            </div>
          </CardHeader>
          {availability.length === 0 ? (
            <CardContent>
              <EmptyState
                icon={Droplet}
                title="No inventory stocked"
                description="Record a verified donation to populate blood bank inventory."
              />
            </CardContent>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-5">Blood Type</th>
                    <th className="py-3 px-4">Available</th>
                    <th className="py-3 px-4">Reserved</th>
                    <th className="py-3 px-5 text-right">Expiring (7d)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {availability.map((a) => {
                    const exp = parseInt(a.expiring_soon || 0, 10);
                    return (
                      <tr key={a.blood_type} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-5 font-bold text-[#DC2626]">
                          {a.blood_type}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#0F172A] tabular-nums">
                          {parseFloat(a.units_available || 0).toFixed(0)}
                        </td>
                        <td className="py-3 px-4 text-[#475569] tabular-nums">
                          {parseFloat(a.units_reserved || 0).toFixed(0)}
                        </td>
                        <td className="py-3 px-5 text-right">
                          <StatusBadge
                            status={exp > 0 ? 'warning' : 'success'}
                            label={`${exp}`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Droplet className="h-4 w-4 text-[#DC2626]" />
              <CardTitle>Recent Donations</CardTitle>
            </div>
          </CardHeader>
          {recentDonations.length === 0 ? (
            <CardContent>
              <EmptyState
                icon={Droplet}
                title="No recent donations"
                description="Completed collections will appear in this log."
              />
            </CardContent>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-5">Donor</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Units</th>
                    <th className="py-3 px-5 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {recentDonations.map((d) => (
                    <tr key={d.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-5 font-medium text-[#0F172A]">
                        {d.donor_name}
                      </td>
                      <td className="py-3 px-4 font-bold text-[#DC2626]">
                        {d.blood_type}
                      </td>
                      <td className="py-3 px-4 text-[#475569] tabular-nums">
                        {d.units}
                      </td>
                      <td className="py-3 px-5 text-right text-xs text-[#64748B] tabular-nums">
                        {new Date(d.donation_date).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Record Donation Modal */}
      <Modal
        open={showRecordModal}
        onClose={() => setShowRecordModal(false)}
        title="Record Blood Donation"
        description="Log a verified collection from an eligible donor"
      >
        {recordError && (
          <AlertBanner tone="error" className="mb-4">
            {recordError}
          </AlertBanner>
        )}

        <form id="record-donation-form" onSubmit={handleRecordDonation} className="space-y-4">
          <div>
            <FieldLabel htmlFor="rec-donor" required>
              Eligible Donor
            </FieldLabel>
            <select
              id="rec-donor"
              className={selectBaseClass}
              value={donorId}
              onChange={(e) => setDonorId(e.target.value)}
              required
            >
              <option value="">Select eligible donor</option>
              {eligibleDonors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name} ({d.blood_type}) — {d.gender || 'Gender N/A'}
                </option>
              ))}
            </select>
          </div>

          {selectedDonor && (
            <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-xs text-sky-900">
              <p className="font-semibold">
                {selectedDonor.full_name} · {selectedDonor.blood_type}
              </p>
              <p className="mt-0.5">
                Minimum Hemoglobin Required:{' '}
                <strong className="tabular-nums">&ge; {minHb} g/dL</strong> (
                {isMale ? 'Male threshold' : 'Female / Other threshold'})
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel htmlFor="rec-units" required>
                Units (1–5)
              </FieldLabel>
              <input
                id="rec-units"
                type="number"
                className={`${inputBaseClass} tabular-nums`}
                value={donationUnits}
                onChange={(e) => setDonationUnits(e.target.value)}
                min={1}
                max={5}
                step={1}
                required
              />
            </div>

            <div>
              <FieldLabel htmlFor="rec-type" required>
                Donation Type
              </FieldLabel>
              <select
                id="rec-type"
                className={selectBaseClass}
                value={donationType}
                onChange={(e) => setDonationType(e.target.value)}
              >
                <option value="voluntary">Voluntary</option>
                <option value="replacement">Replacement</option>
              </select>
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="rec-hb">Hemoglobin Reading (g/dL)</FieldLabel>
            <input
              id="rec-hb"
              type="number"
              className={`${inputBaseClass} tabular-nums`}
              value={hemoglobin}
              onChange={(e) => setHemoglobin(e.target.value)}
              step="0.1"
              min="7"
              max="20"
              placeholder={selectedDonor ? `Min ${minHb} g/dL` : 'e.g. 13.8'}
            />
          </div>

          <div>
            <FieldLabel htmlFor="rec-notes">Clinical Staff Notes</FieldLabel>
            <textarea
              id="rec-notes"
              rows={2}
              className={textareaBaseClass}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Collection observations or donor feedback..."
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setShowRecordModal(false)}
              disabled={recordLoading}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={recordLoading}>
              {recordLoading ? 'Recording...' : 'Record Donation'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

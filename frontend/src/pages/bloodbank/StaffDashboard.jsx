import { useState, useEffect, useCallback } from 'react';
import { Building2, Plus } from 'lucide-react';
import * as authAPI from '../../api/auth';
import * as donorAPI from '../../api/donor';
import * as donationAPI from '../../api/donation';
import * as inventoryAPI from '../../api/inventory';
import * as requestAPI from '../../api/request';
import { useAuth } from '../../context/AuthContext';
import { COMPONENT_TYPES } from '../../utils/roles';
import {
  daysSinceClinicalDate,
  formatClinicalDate,
  parseClinicalDateUtc,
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

function isDonorStrictlyEligible(d) {
  if (!d || d.status !== 'eligible') return false;
  const now = new Date();
  if (d.deferral_until) {
    const deferDate = new Date(d.deferral_until);
    if (!Number.isNaN(deferDate.getTime()) && deferDate > now) return false;
  }
  if (d.last_donation_date) {
    const elapsed = daysSinceClinicalDate(d.last_donation_date);
    if (elapsed < 56) return false;
  }
  if (d.next_eligible_date) {
    const nextUtc = parseClinicalDateUtc(d.next_eligible_date);
    const todayUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    if (nextUtc && nextUtc > todayUtc) return false;
  }
  return true;
}

export default function StaffDashboard() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();

  const [availability, setAvailability] = useState([]);
  const [recentDonations, setRecentDonations] = useState([]);
  const [eligibleDonors, setEligibleDonors] = useState([]);
  const [expiringCount, setExpiringCount] = useState(0);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [partialErrors, setPartialErrors] = useState([]);
  const [loading, setLoading] = useState(true);

  // Bank Pending Setup modal/drawer
  const [showBankModal, setShowBankModal] = useState(false);
  const [bankForm, setBankForm] = useState({
    name: '',
    address: '',
    phone: '',
    license_number: '',
  });
  const [bankLoading, setBankLoading] = useState(false);
  const [bankError, setBankError] = useState('');

  // Record donation modal
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [donorId, setDonorId] = useState('');
  const [componentType, setComponentType] = useState('Whole Blood');
  const [donationType, setDonationType] = useState('voluntary');
  const [hemoglobin, setHemoglobin] = useState('');
  const [ttiCleared, setTtiCleared] = useState(false);
  const [notes, setNotes] = useState('');
  const [recordLoading, setRecordLoading] = useState(false);
  const [recordError, setRecordError] = useState('');

  const isBankPendingSetup =
    user?.blood_bank_address === 'Pending Setup' ||
    !user?.blood_bank_id ||
    user?.blood_bank_name === 'Pending Setup';

  useEffect(() => {
    if (user) {
      setBankForm({
        name:
          user.blood_bank_name && user.blood_bank_name !== 'Pending Setup'
            ? user.blood_bank_name
            : '',
        address:
          user.blood_bank_address && user.blood_bank_address !== 'Pending Setup'
            ? user.blood_bank_address
            : '',
        phone: user.blood_bank_phone || user.phone || '',
        license_number: user.license_number || '',
      });
    }
  }, [user]);

  const fetchDashboard = useCallback(async () => {
    const errors = [];
    try {
      const [availRes, donationsRes, expiringRes, requestsRes, donorsRes] =
        await Promise.allSettled([
          inventoryAPI.getAvailability(),
          donationAPI.list({ limit: 8 }),
          inventoryAPI.getExpiring(),
          requestAPI.getAllRequests(),
          donorAPI.listDonors({ limit: 100 }),
        ]);

      if (availRes.status === 'fulfilled') {
        setAvailability(availRes.value.availability || []);
      } else {
        errors.push('Inventory availability');
      }

      if (donationsRes.status === 'fulfilled') {
        setRecentDonations(donationsRes.value.donations || []);
      } else {
        errors.push('Recent donations');
      }

      if (expiringRes.status === 'fulfilled') {
        const list = expiringRes.value.expiring || [];
        setExpiringCount(expiringRes.value.count ?? list.length);
      } else {
        errors.push('Expiring inventory');
      }

      if (requestsRes.status === 'fulfilled') {
        const reqs = requestsRes.value.requests || [];
        setPendingRequestsCount(
          reqs.filter(
            (r) => r.status === 'pending' || r.status === 'partially_fulfilled'
          ).length
        );
      } else {
        errors.push('Hospital requests');
      }

      if (donorsRes.status === 'fulfilled') {
        const allDonors = donorsRes.value.donors || [];
        setEligibleDonors(allDonors.filter(isDonorStrictlyEligible));
      } else {
        errors.push('Eligible donors');
      }

      setPartialErrors(errors);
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
      const res = await donorAPI.listDonors({ limit: 100 });
      const fullList = res.donors || [];
      setEligibleDonors(fullList.filter(isDonorStrictlyEligible));
    } catch {
      toast.error('Failed to refresh eligible donors list.');
    }
  };

  const handleRecordDonation = async (e) => {
    e.preventDefault();
    setRecordError('');

    const parsedHb = parseFloat(hemoglobin);
    if (Number.isNaN(parsedHb) || parsedHb < 7 || parsedHb > 20) {
      setRecordError('Enter a valid hemoglobin reading between 7.0 and 20.0 g/dL.');
      return;
    }

    setRecordLoading(true);
    try {
      await donationAPI.record({
        donor_id: parseInt(donorId, 10),
        units: 1,
        component_type: componentType,
        donation_type: donationType,
        hemoglobin_reading: parsedHb,
        tti_cleared: ttiCleared,
        staff_notes: notes.trim() || null,
      });

      toast.success(
        ttiCleared
          ? `1 unit of ${componentType} recorded and released to available stock.`
          : `1 unit of ${componentType} recorded into TTI quarantine.`
      );
      setShowRecordModal(false);
      setDonorId('');
      setComponentType('Whole Blood');
      setHemoglobin('');
      setTtiCleared(false);
      setNotes('');
      fetchDashboard();
    } catch (err) {
      setRecordError(err.response?.data?.error || 'Failed to record donation.');
    } finally {
      setRecordLoading(false);
    }
  };

  const handleSaveBankSetup = async (e) => {
    e.preventDefault();
    setBankError('');
    setBankLoading(true);
    try {
      await authAPI.updateBank({
        name: bankForm.name.trim(),
        address: bankForm.address.trim(),
        phone: bankForm.phone.trim() || undefined,
        license_number: bankForm.license_number.trim() || undefined,
      });
      await refreshUser();
      toast.success('Blood bank facility profile updated.');
      setShowBankModal(false);
      fetchDashboard();
    } catch (err) {
      setBankError(err.response?.data?.error || 'Failed to update blood bank details.');
    } finally {
      setBankLoading(false);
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

  const ledgerItems = [
    {
      index: '01',
      eyebrow: 'UNITS AVAILABLE',
      value: String(totalUnits),
      sublabel: `${availability.length} active blood group lines`,
      tone: 'default',
    },
    {
      index: '02',
      eyebrow: 'ACTIVE REQUESTS',
      value: String(pendingRequestsCount),
      sublabel: 'Pending hospital dispatches',
      tone: pendingRequestsCount > 0 ? 'amber' : 'default',
    },
    {
      index: '03',
      eyebrow: 'EXPIRING IN 7D',
      value: String(displayedExpiring),
      sublabel: 'FIFO dispatch or review required',
      tone: displayedExpiring > 0 ? 'crimson' : 'emerald',
    },
    {
      index: '04',
      eyebrow: 'ELIGIBLE DONORS',
      value: String(eligibleDonors.length),
      sublabel: 'Cleared past 56-day cooldown',
      tone: 'emerald',
    },
  ];

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-28 border-y border-[#E5E5E5] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-xl border border-[#E5E5E5] animate-pulse" />
          <div className="h-72 rounded-xl border border-[#E5E5E5] animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75]">
            Blood Bank Operations
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1D20] tracking-tight mt-0.5">
            {user?.blood_bank_name && user.blood_bank_name !== 'Pending Setup'
              ? user.blood_bank_name
              : 'Operations Overview'}
          </h1>
          <p className="text-xs text-[#6B6E75] mt-1">
            Real-time stock availability, verified collections, and hospital fulfillment queue
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="md"
            onClick={() => setShowBankModal(true)}
          >
            <Building2 className="h-4 w-4" />
            Bank Details
          </Button>
          <Button variant="primary" size="md" onClick={handleOpenRecordModal}>
            <Plus className="h-4 w-4" />
            Record Donation
          </Button>
        </div>
      </div>

      {/* Pending Bank Setup Banner */}
      {isBankPendingSetup && (
        <AlertBanner
          tone="warning"
          title="Blood Bank Profile Setup Pending"
          action={
            <Button
              variant="dark"
              size="xs"
              onClick={() => setShowBankModal(true)}
            >
              Complete Bank Setup
            </Button>
          }
        >
          Your facility address and license details are still marked as Pending Setup. Configure them so partner hospitals can identify your stock.
        </AlertBanner>
      )}

      {/* Partial Error Alerts from Promise.allSettled */}
      {partialErrors.length > 0 && (
        <AlertBanner
          tone="error"
          title="Partial Telemetry Failure"
          action={
            <Button variant="secondary" size="xs" onClick={fetchDashboard}>
              Retry
            </Button>
          }
        >
          Unable to load: {partialErrors.join(', ')}. Displayed counts reflect available responses only.
        </AlertBanner>
      )}

      {/* 4-Column Hairline Ledger Strip */}
      <LedgerStrip items={ledgerItems} cols={4} />

      {/* Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Inventory by Blood Type</CardTitle>
            <span className="font-mono text-[11px] text-[#6B6E75]">
              LIVE STOCK
            </span>
          </CardHeader>
          {availability.length === 0 ? (
            <CardContent>
              <EmptyState
                title="No inventory stocked"
                description="Record a verified donation or clear TTI quarantine batches to populate available inventory."
              />
            </CardContent>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E5E5] bg-[#F3F4F6] font-mono text-[11px] uppercase tracking-[0.06em] text-[#6B6E75]">
                    <th className="py-3 px-5">Blood Type</th>
                    <th className="py-3 px-4">Component</th>
                    <th className="py-3 px-4">Available</th>
                    <th className="py-3 px-4">Reserved</th>
                    <th className="py-3 px-5 text-right">Expiring (7d)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5] text-sm">
                  {availability.map((a, idx) => {
                    const exp = parseInt(a.expiring_soon || 0, 10);
                    return (
                      <tr
                        key={`${a.blood_type}-${a.component_type || 'wb'}-${idx}`}
                        className="hover:bg-[#F3F4F6]/50"
                      >
                        <td className="py-3 px-5">
                          <BloodGroupTag group={a.blood_type} />
                        </td>
                        <td className="py-3 px-4 text-xs text-[#475569]">
                          {a.component_type || 'Whole Blood'}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs font-medium text-[#1C1D20] tabular-nums">
                          {parseFloat(a.units_available || 0).toFixed(0)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#475569] tabular-nums">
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
            <CardTitle>Recent Donations</CardTitle>
            <span className="font-mono text-[11px] text-[#6B6E75]">
              LAST {recentDonations.length}
            </span>
          </CardHeader>
          {recentDonations.length === 0 ? (
            <CardContent>
              <EmptyState
                title="No recent donations"
                description="Completed collections will appear in this clinical ledger."
              />
            </CardContent>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E5E5] bg-[#F3F4F6] font-mono text-[11px] uppercase tracking-[0.06em] text-[#6B6E75]">
                    <th className="py-3 px-5">Donor</th>
                    <th className="py-3 px-4">Group / Component</th>
                    <th className="py-3 px-4">Hb</th>
                    <th className="py-3 px-5 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5] text-sm">
                  {recentDonations.map((d) => (
                    <tr key={d.id} className="hover:bg-[#F3F4F6]/50">
                      <td className="py-3 px-5 font-medium text-[#1C1D20]">
                        {d.donor_name}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <BloodGroupTag group={d.blood_type} />
                          <span className="text-xs text-[#6B6E75]">
                            {d.component_type || 'Whole Blood'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#475569] tabular-nums">
                        {d.hemoglobin_reading != null
                          ? `${d.hemoglobin_reading} g/dL`
                          : '—'}
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-xs text-[#6B6E75] tabular-nums">
                        {formatClinicalDate(d.donation_date)}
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
        description="Log a verified 1-unit collection from a strictly eligible donor"
      >
        {recordError && (
          <AlertBanner tone="error" className="mb-4">
            {recordError}
          </AlertBanner>
        )}

        <form onSubmit={handleRecordDonation} className="space-y-4">
          <div>
            <FieldLabel htmlFor="rec-donor" required>
              Eligible Donor (Cleared &amp; Past 56-Day Cooldown)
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
            {eligibleDonors.length === 0 && (
              <p className="font-mono text-[11px] text-[#D97706] mt-1.5">
                No donors currently pass status + deferral + 56-day cooldown checks.
              </p>
            )}
          </div>

          {selectedDonor && (
            <div className="p-3 rounded-lg bg-[#F3F4F6] border border-[#E5E5E5] text-xs text-[#1C1D20]">
              <p className="font-medium">
                {selectedDonor.full_name} · {selectedDonor.blood_type}
              </p>
              <p className="text-[#475569] mt-0.5">
                Minimum Hemoglobin Required:{' '}
                <strong className="font-mono text-[#1C1D20] tabular-nums">
                  &ge; {minHb} g/dL
                </strong>{' '}
                ({isMale ? 'Male threshold' : 'Female / Other threshold'})
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel htmlFor="rec-component" required>
                Component Type
              </FieldLabel>
              <select
                id="rec-component"
                className={selectBaseClass}
                value={componentType}
                onChange={(e) => setComponentType(e.target.value)}
                required
              >
                {COMPONENT_TYPES.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel htmlFor="rec-hb" required>
                Hemoglobin Reading (g/dL)
              </FieldLabel>
              <input
                id="rec-hb"
                type="number"
                className={`${inputBaseClass} font-mono tabular-nums`}
                value={hemoglobin}
                onChange={(e) => setHemoglobin(e.target.value)}
                step="0.1"
                min="7"
                max="20"
                placeholder={selectedDonor ? `Min ${minHb} g/dL` : 'e.g. 13.8'}
                required
              />
            </div>

            <div>
              <FieldLabel>Collection Volume</FieldLabel>
              <div className="h-10 px-3.5 rounded-lg border border-[#E5E5E5] bg-[#F3F4F6] flex items-center justify-between text-xs text-[#475569]">
                <span className="font-mono font-medium text-[#1C1D20]">1 unit</span>
                <span>Fixed per sitting</span>
              </div>
            </div>
          </div>

          <label className="flex items-start gap-3 p-3 rounded-lg border border-[#E5E5E5] bg-[#F3F4F6]/60 cursor-pointer">
            <input
              type="checkbox"
              checked={ttiCleared}
              onChange={(e) => setTtiCleared(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#DC2626] rounded border-[#E5E5E5]"
            />
            <div className="text-xs">
              <span className="font-medium text-[#1C1D20] block">
                TTI Screen Fast-Release (Pre-Cleared)
              </span>
              <span className="text-[#6B6E75]">
                Leave unchecked to place batch in TTI quarantine for mandatory screening before dispatch.
              </span>
            </div>
          </label>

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
            <Button
              type="submit"
              variant="primary"
              loading={recordLoading}
              disabled={eligibleDonors.length === 0}
            >
              {recordLoading ? 'Recording...' : 'Record 1 Unit'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Bank Details Setup Modal */}
      <Modal
        open={showBankModal}
        onClose={() => setShowBankModal(false)}
        title="Blood Bank Facility Details"
        description="Configure your blood bank name, address, and regulatory license"
      >
        {bankError && (
          <AlertBanner tone="error" className="mb-4">
            {bankError}
          </AlertBanner>
        )}

        <form onSubmit={handleSaveBankSetup} className="space-y-4">
          <div>
            <FieldLabel htmlFor="bank-name" required>
              Blood Bank Name
            </FieldLabel>
            <input
              id="bank-name"
              type="text"
              className={inputBaseClass}
              value={bankForm.name}
              onChange={(e) => setBankForm({ ...bankForm, name: e.target.value })}
              placeholder="Central Regional Blood Bank"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel htmlFor="bank-license">License Number</FieldLabel>
              <input
                id="bank-license"
                type="text"
                className={`${inputBaseClass} font-mono`}
                value={bankForm.license_number}
                onChange={(e) =>
                  setBankForm({ ...bankForm, license_number: e.target.value })
                }
                placeholder="BNK-2026-0042"
              />
            </div>
            <div>
              <FieldLabel htmlFor="bank-phone">Facility Phone</FieldLabel>
              <input
                id="bank-phone"
                type="tel"
                className={inputBaseClass}
                value={bankForm.phone}
                onChange={(e) =>
                  setBankForm({ ...bankForm, phone: e.target.value })
                }
                placeholder="+91 80 2222 4444"
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="bank-address" required>
              Facility Address
            </FieldLabel>
            <textarea
              id="bank-address"
              rows={2}
              className={textareaBaseClass}
              value={bankForm.address}
              onChange={(e) =>
                setBankForm({ ...bankForm, address: e.target.value })
              }
              placeholder="Full clinical street address"
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setShowBankModal(false)}
              disabled={bankLoading}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={bankLoading}>
              Save Bank Details
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

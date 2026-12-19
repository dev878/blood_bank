import { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, Droplet, ShieldAlert, Trash2 } from 'lucide-react';
import * as inventoryAPI from '../../api/inventory';
import { BLOOD_TYPES, COMPONENT_TYPES } from '../../utils/roles';
import { formatClinicalDate } from '../../utils/date';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import StatusBadge, { BloodGroupTag } from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastProvider';
import {
  AlertBanner,
  FieldLabel,
  selectBaseClass,
  textareaBaseClass,
} from '../../components/ui/FormControls';

export default function InventoryView() {
  const toast = useToast();

  const [inventory, setInventory] = useState([]);
  const [allBatches, setAllBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bloodFilter, setBloodFilter] = useState('');
  const [componentFilter, setComponentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('available');

  // Discard modal
  const [discardTarget, setDiscardTarget] = useState(null);
  const [discardReason, setDiscardReason] = useState('');
  const [discardLoading, setDiscardLoading] = useState(false);

  // TTI Screening modal (for Mark Reactive confirmation / notes)
  const [ttiTarget, setTtiTarget] = useState(null);
  const [ttiNotes, setTtiNotes] = useState('');
  const [ttiLoadingId, setTtiLoadingId] = useState(null);

  const fetchInventory = useCallback(async () => {
    try {
      const params = {
        status: statusFilter || 'all',
      };
      if (bloodFilter) params.blood_type = bloodFilter;
      if (componentFilter) params.component_type = componentFilter;

      const [invRes, summaryRes] = await Promise.allSettled([
        inventoryAPI.getInventory(params),
        inventoryAPI.getInventory({ status: 'all' }),
      ]);

      if (invRes.status === 'fulfilled') {
        const list = invRes.value.inventory || [];
        const filtered = componentFilter
          ? list.filter(
              (item) => (item.component_type || 'Whole Blood') === componentFilter
            )
          : list;
        setInventory(filtered);
      } else {
        toast.error('Failed to load blood inventory.');
      }

      if (summaryRes.status === 'fulfilled') {
        setAllBatches(summaryRes.value.inventory || []);
      }
    } finally {
      setLoading(false);
    }
  }, [bloodFilter, componentFilter, statusFilter, toast]);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  const getDaysUntilExpiry = (expiryDate) => {
    const diff = new Date(expiryDate) - new Date();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const handleConfirmDiscard = async (e) => {
    e.preventDefault();
    if (!discardTarget || !discardReason.trim()) return;
    setDiscardLoading(true);
    try {
      await inventoryAPI.discardItem(discardTarget.id, {
        reason: discardReason.trim(),
      });
      toast.success(`Batch #${discardTarget.id} moved to wastage audit log.`);
      setDiscardTarget(null);
      setDiscardReason('');
      fetchInventory();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to discard unit.');
    } finally {
      setDiscardLoading(false);
    }
  };

  const handleClearTti = async (item) => {
    setTtiLoadingId(item.id);
    try {
      await inventoryAPI.screenTti(item.id, {
        result: 'cleared',
      });
      toast.success(`Batch #${item.id} cleared TTI screening and released to Available.`);
      fetchInventory();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to clear TTI screening.');
    } finally {
      setTtiLoadingId(null);
    }
  };

  const handleConfirmReactive = async (e) => {
    e.preventDefault();
    if (!ttiTarget) return;
    setTtiLoadingId(ttiTarget.id);
    try {
      await inventoryAPI.screenTti(ttiTarget.id, {
        result: 'reactive',
        notes: ttiNotes.trim() || 'TTI reactive screening — auto-discarded',
      });
      toast.info(
        `Batch #${ttiTarget.id} marked TTI Reactive and auto-discarded to wastage.`
      );
      setTtiTarget(null);
      setTtiNotes('');
      fetchInventory();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to record reactive screening.');
    } finally {
      setTtiLoadingId(null);
    }
  };

  // Compute summary by blood group and by component across Available, Reserved, Quarantine
  const groupSummary = BLOOD_TYPES.reduce((acc, bt) => {
    acc[bt] = { available: 0, reserved: 0, quarantine: 0 };
    return acc;
  }, {});

  const componentSummary = COMPONENT_TYPES.reduce((acc, ct) => {
    acc[ct] = { available: 0, reserved: 0, quarantine: 0 };
    return acc;
  }, {});

  for (const item of allBatches) {
    const bt = item.blood_type;
    const ct = item.component_type || 'Whole Blood';
    const avail = Number(item.units_available || 0);
    const res = Number(item.units_reserved || 0);

    if (groupSummary[bt]) {
      if (item.status === 'available') groupSummary[bt].available += avail;
      if (item.status === 'quarantine') groupSummary[bt].quarantine += avail;
      groupSummary[bt].reserved += res;
    }
    if (componentSummary[ct]) {
      if (item.status === 'available') componentSummary[ct].available += avail;
      if (item.status === 'quarantine') componentSummary[ct].quarantine += avail;
      componentSummary[ct].reserved += res;
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75]">
          FIFO Cold Chain
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1D20] tracking-tight mt-0.5">
          Inventory Management
        </h1>
        <p className="text-xs text-[#6B6E75] mt-1">
          FIFO-ordered blood units (earliest expiry first), TTI quarantine release, and wastage controls
        </p>
      </div>

      {/* Blood-group summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 border border-[#E5E5E5] rounded-xl overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-[#E5E5E5] bg-white">
        {BLOOD_TYPES.map((bt) => {
          const stats = groupSummary[bt];
          const active = bloodFilter === bt;
          return (
            <button
              key={bt}
              type="button"
              onClick={() => setBloodFilter(active ? '' : bt)}
              className={[
                'p-3.5 text-left transition-colors cursor-pointer',
                active ? 'bg-[#1C1D20] text-white' : 'bg-white hover:bg-[#F3F4F6]',
              ].join(' ')}
            >
              <div className="flex items-center justify-between">
                <span
                  className={[
                    'font-mono text-xs font-medium',
                    active ? 'text-white' : 'text-[#1C1D20]',
                  ].join(' ')}
                >
                  {bt}
                </span>
                {stats.quarantine > 0 && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#D97706]"
                    title={`${stats.quarantine} in quarantine`}
                  />
                )}
              </div>
              <div
                className={[
                  'font-display text-xl font-semibold mt-1.5 tabular-nums',
                  active ? 'text-white' : 'text-[#1C1D20]',
                ].join(' ')}
              >
                {stats.available.toFixed(0)}
              </div>
              <div
                className={[
                  'font-mono text-[10px] mt-1 tabular-nums',
                  active ? 'text-white/70' : 'text-[#6B6E75]',
                ].join(' ')}
              >
                R:{stats.reserved.toFixed(0)} · Q:{stats.quarantine.toFixed(0)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Component Breakdown Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E5E5E5] divide-y lg:divide-y-0 lg:divide-x divide-[#E5E5E5] bg-white">
        {COMPONENT_TYPES.map((ct, idx) => {
          const stats = componentSummary[ct];
          const active = componentFilter === ct;
          return (
            <button
              key={ct}
              type="button"
              onClick={() => setComponentFilter(active ? '' : ct)}
              className={[
                'py-3.5 px-4 text-left transition-colors cursor-pointer',
                active ? 'bg-[#F3F4F6]' : 'hover:bg-[#F3F4F6]/60',
              ].join(' ')}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B6E75]">
                  0{idx + 1} / {ct}
                </span>
                {active && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" />
                )}
              </div>
              <div className="mt-1.5 flex items-baseline gap-4 font-mono text-xs tabular-nums">
                <span className="text-[#1C1D20] font-medium">
                  Avail: {stats.available.toFixed(0)}
                </span>
                <span className="text-[#475569]">
                  Res: {stats.reserved.toFixed(0)}
                </span>
                <span className="text-[#D97706]">
                  Quar: {stats.quarantine.toFixed(0)}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
            aria-label="Filter by component type"
            className={selectBaseClass}
            value={componentFilter}
            onChange={(e) => setComponentFilter(e.target.value)}
          >
            <option value="">All Component Types</option>
            {COMPONENT_TYPES.map((ct) => (
              <option key={ct} value={ct}>
                {ct}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by inventory status"
            className={selectBaseClass}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="available">Available</option>
            <option value="quarantine">Quarantine (TTI Pending)</option>
            <option value="reserved">Reserved</option>
            <option value="dispatched">Dispatched</option>
            <option value="expired">Expired</option>
            <option value="discarded">Discarded</option>
            <option value="">All Statuses</option>
          </select>
        </div>
      </Card>

      {/* Inventory Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-8 text-center font-mono text-xs text-[#6B6E75]">
            Loading inventory...
          </div>
        ) : inventory.length === 0 ? (
          <EmptyState
            icon={Droplet}
            title="No inventory units found"
            description="No blood batches match the selected filters."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#F3F4F6] font-mono text-[11px] uppercase tracking-[0.06em] text-[#6B6E75]">
                  <th className="py-3 px-5">Batch</th>
                  <th className="py-3 px-4">Group / Component</th>
                  <th className="py-3 px-4">Avail</th>
                  <th className="py-3 px-4">Res</th>
                  <th className="py-3 px-4">Collected</th>
                  <th className="py-3 px-4">Expires</th>
                  <th className="py-3 px-4">Shelf Life</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] text-sm">
                {inventory.map((item) => {
                  const daysLeft = getDaysUntilExpiry(item.expiry_date);
                  const isQuarantine = item.status === 'quarantine';
                  const canDiscard =
                    (item.status === 'available' || item.status === 'quarantine') &&
                    Number(item.units_available) > 0;

                  return (
                    <tr key={item.id} className="hover:bg-[#F3F4F6]/50">
                      <td className="py-3 px-5 font-mono text-xs text-[#475569]">
                        #{item.id}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <BloodGroupTag group={item.blood_type} />
                          <span className="text-xs text-[#475569]">
                            {item.component_type || 'Whole Blood'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums font-medium text-[#1C1D20]">
                        {parseFloat(item.units_available || 0).toFixed(0)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#475569]">
                        {parseFloat(item.units_reserved || 0).toFixed(0)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#6B6E75] tabular-nums">
                        {formatClinicalDate(item.collection_date)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#6B6E75] tabular-nums">
                        {formatClinicalDate(item.expiry_date)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge
                          status={
                            daysLeft <= 0
                              ? 'expired'
                              : daysLeft <= 7
                                ? 'warning'
                                : 'available'
                          }
                          label={daysLeft <= 0 ? 'Expired' : `${daysLeft}d left`}
                        />
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="py-3 px-5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {isQuarantine && (
                            <>
                              <Button
                                variant="success"
                                size="xs"
                                loading={ttiLoadingId === item.id}
                                onClick={() => handleClearTti(item)}
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Clear
                              </Button>
                              <Button
                                variant="dangerOutline"
                                size="xs"
                                disabled={ttiLoadingId === item.id}
                                onClick={() => {
                                  setTtiTarget(item);
                                  setTtiNotes('');
                                }}
                              >
                                <ShieldAlert className="h-3 w-3" />
                                Reactive
                              </Button>
                            </>
                          )}
                          {canDiscard && (
                            <Button
                              variant="secondary"
                              size="xs"
                              onClick={() => {
                                setDiscardTarget(item);
                                setDiscardReason(daysLeft <= 0 ? 'Expired' : '');
                              }}
                            >
                              <Trash2 className="h-3 w-3" />
                              Discard
                            </Button>
                          )}
                          {!isQuarantine && !canDiscard && (
                            <span className="font-mono text-xs text-[#6B6E75]">
                              —
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* TTI Reactive Confirmation Modal */}
      <Modal
        open={Boolean(ttiTarget)}
        onClose={() => setTtiTarget(null)}
        title="Confirm TTI Reactive Result"
        description={
          ttiTarget
            ? `Batch #${ttiTarget.id} (${ttiTarget.blood_type} · ${ttiTarget.component_type || 'Whole Blood'})`
            : ''
        }
      >
        <AlertBanner tone="error" className="mb-4">
          Marking a unit as TTI Reactive permanently auto-discards the batch and records it in the wastage audit log.
        </AlertBanner>
        <form onSubmit={handleConfirmReactive} className="space-y-4">
          <div>
            <FieldLabel htmlFor="tti-reactive-notes">
              Lab Screening Notes
            </FieldLabel>
            <textarea
              id="tti-reactive-notes"
              rows={3}
              className={textareaBaseClass}
              placeholder="e.g. Reactive ELISA screen — Biohazard disposal protocol initiated"
              value={ttiNotes}
              onChange={(e) => setTtiNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setTtiTarget(null)}
              disabled={Boolean(ttiLoadingId)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={Boolean(ttiLoadingId)}
            >
              Mark Reactive &amp; Discard
            </Button>
          </div>
        </form>
      </Modal>

      {/* Discard Modal */}
      <Modal
        open={Boolean(discardTarget)}
        onClose={() => setDiscardTarget(null)}
        title="Discard Blood Unit"
        description={
          discardTarget
            ? `Log wastage reason for Batch #${discardTarget.id} (${discardTarget.blood_type})`
            : ''
        }
      >
        <form onSubmit={handleConfirmDiscard} className="space-y-4">
          <div>
            <FieldLabel htmlFor="inv-discard-reason" required>
              Discard Reason
            </FieldLabel>
            <textarea
              id="inv-discard-reason"
              rows={3}
              className={textareaBaseClass}
              placeholder="e.g. Storage temperature excursion, damaged bag seal, hemolysis, or expired..."
              value={discardReason}
              onChange={(e) => setDiscardReason(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setDiscardTarget(null)}
              disabled={discardLoading}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={discardLoading}>
              Confirm Discard
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

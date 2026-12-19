import { useState, useEffect, useCallback } from 'react';
import { Droplet, Trash2 } from 'lucide-react';
import * as inventoryAPI from '../../api/inventory';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import StatusBadge from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastProvider';
import {
  FieldLabel,
  selectBaseClass,
  textareaBaseClass,
} from '../../components/ui/FormControls';

const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export default function InventoryView() {
  const toast = useToast();

  const [inventory, setInventory] = useState([]);
  const [availability, setAvailability] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bloodFilter, setBloodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('available');

  // Discard modal
  const [discardTarget, setDiscardTarget] = useState(null);
  const [discardReason, setDiscardReason] = useState('');
  const [discardLoading, setDiscardLoading] = useState(false);

  const fetchInventory = useCallback(async () => {
    try {
      const params = {};
      if (bloodFilter) params.blood_type = bloodFilter;
      if (statusFilter) params.status = statusFilter;

      const [inv, avail] = await Promise.all([
        inventoryAPI.getInventory(params),
        inventoryAPI.getAvailability(),
      ]);

      setInventory(inv.inventory || []);
      setAvailability(avail.availability || []);
    } catch {
      toast.error('Failed to load blood inventory.');
    } finally {
      setLoading(false);
    }
  }, [bloodFilter, statusFilter, toast]);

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
      toast.success(`Inventory unit #${discardTarget.id} marked as discarded.`);
      setDiscardTarget(null);
      setDiscardReason('');
      fetchInventory();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to discard unit.');
    } finally {
      setDiscardLoading(false);
    }
  };

  const availabilityMap = availability.reduce((acc, item) => {
    acc[item.blood_type] = item;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
          Inventory Management
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          FIFO-ordered blood units (earliest expiry first) across all blood groups
        </p>
      </div>

      {/* Blood-group availability summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {BLOOD_TYPES.map((bt) => {
          const item = availabilityMap[bt];
          const availUnits = item ? parseFloat(item.units_available || 0) : 0;
          const active = bloodFilter === bt;
          return (
            <button
              key={bt}
              type="button"
              onClick={() => setBloodFilter(active ? '' : bt)}
              className={[
                'p-3 rounded-xl border text-left transition-colors cursor-pointer',
                active
                  ? 'bg-[#FEF2F2] border-[#DC2626]'
                  : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1]',
              ].join(' ')}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#DC2626]">{bt}</span>
                {item && parseInt(item.expiring_soon || 0, 10) > 0 && (
                  <span className="h-2 w-2 rounded-full bg-[#D97706]" title="Expiring soon" />
                )}
              </div>
              <div className="text-lg font-bold text-[#0F172A] mt-1 tabular-nums">
                {availUnits.toFixed(0)}
              </div>
              <div className="text-[11px] text-[#64748B]">units</div>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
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
            aria-label="Filter by inventory status"
            className={selectBaseClass}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="available">Available</option>
            <option value="reserved">Reserved</option>
            <option value="dispatched">Dispatched</option>
            <option value="expired">Expired</option>
            <option value="">All Statuses</option>
          </select>
        </div>
      </Card>

      {/* Inventory Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#64748B]">
            Loading inventory...
          </div>
        ) : inventory.length === 0 ? (
          <EmptyState
            icon={Droplet}
            title="No inventory units found"
            description="No blood units match the selected filters."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-5">Batch ID</th>
                  <th className="py-3 px-4">Blood Type</th>
                  <th className="py-3 px-4">Available</th>
                  <th className="py-3 px-4">Reserved</th>
                  <th className="py-3 px-4">Collected</th>
                  <th className="py-3 px-4">Expires</th>
                  <th className="py-3 px-4">Shelf Life</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {inventory.map((item) => {
                  const daysLeft = getDaysUntilExpiry(item.expiry_date);
                  const canDiscard =
                    item.status === 'available' &&
                    Number(item.units_available) > 0 &&
                    daysLeft <= 7;

                  return (
                    <tr key={item.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-5 font-mono text-xs text-[#475569]">
                        #{item.id}
                      </td>
                      <td className="py-3 px-4 font-bold text-[#DC2626]">
                        {item.blood_type}
                      </td>
                      <td className="py-3 px-4 tabular-nums font-medium text-[#0F172A]">
                        {parseFloat(item.units_available || 0).toFixed(0)}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[#475569]">
                        {parseFloat(item.units_reserved || 0).toFixed(0)}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#64748B] tabular-nums">
                        {new Date(item.collection_date).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#64748B] tabular-nums">
                        {new Date(item.expiry_date).toLocaleDateString()}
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
                        {canDiscard ? (
                          <Button
                            variant="dangerOutline"
                            size="xs"
                            onClick={() => {
                              setDiscardTarget(item);
                              setDiscardReason(daysLeft <= 0 ? 'Expired' : '');
                            }}
                          >
                            <Trash2 className="h-3 w-3" />
                            Discard
                          </Button>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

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
              placeholder="e.g. Expired past shelf life, storage temperature excursion, seal damaged..."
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

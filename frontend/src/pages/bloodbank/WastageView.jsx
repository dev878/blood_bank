import { useState, useEffect, useCallback } from 'react';
import { AlertTriangle, CheckCircle2, FileWarning, Trash2 } from 'lucide-react';
import * as inventoryAPI from '../../api/inventory';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import StatusBadge from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastProvider';
import { FieldLabel, textareaBaseClass } from '../../components/ui/FormControls';

export default function WastageView() {
  const toast = useToast();

  const [expiring, setExpiring] = useState([]);
  const [wastage, setWastage] = useState([]);
  const [loading, setLoading] = useState(true);

  const [discardTarget, setDiscardTarget] = useState(null);
  const [discardReason, setDiscardReason] = useState('');
  const [discardLoading, setDiscardLoading] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [expRes, wasRes] = await Promise.all([
        inventoryAPI.getExpiring(),
        inventoryAPI.getWastage(),
      ]);
      setExpiring(expRes.expiring || []);
      setWastage(wasRes.wastage || []);
    } catch {
      toast.error('Failed to load expiry & wastage records.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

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
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to discard unit.');
    } finally {
      setDiscardLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="h-72 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
        <div className="h-72 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
          Expiry &amp; Wastage Monitoring
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Units nearing expiry within 7 days and immutable wastage audit log
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Expiry Alerts */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#D97706]" />
              <CardTitle>Expiry Alerts (Next 7 Days)</CardTitle>
            </div>
            <StatusBadge
              status={expiring.length > 0 ? 'danger' : 'success'}
              label={`${expiring.length} ${expiring.length === 1 ? 'Batch' : 'Batches'}`}
            />
          </CardHeader>
          <CardContent className="space-y-3">
            {expiring.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="No expiring inventory"
                description="All active blood units have more than 7 days of shelf life remaining."
              />
            ) : (
              expiring.map((unit) => (
                <div
                  key={unit.id}
                  className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-[#DC2626]">
                        {unit.blood_type}
                      </span>
                      <span className="font-mono text-xs text-[#64748B]">
                        #{unit.id}
                      </span>
                      <StatusBadge
                        status={unit.days_until_expiry <= 0 ? 'expired' : 'warning'}
                        label={
                          unit.days_until_expiry <= 0
                            ? 'Expired'
                            : `${unit.days_until_expiry}d left`
                        }
                      />
                    </div>
                    <p className="text-xs text-[#64748B] mt-1 tabular-nums">
                      Expires {new Date(unit.expiry_date).toLocaleDateString()} &middot;{' '}
                      {parseFloat(unit.units_available || 0).toFixed(0)} unit(s)
                    </p>
                  </div>
                  <Button
                    variant="dangerOutline"
                    size="sm"
                    onClick={() => {
                      setDiscardTarget(unit);
                      setDiscardReason(
                        unit.days_until_expiry <= 0 ? 'Expired' : ''
                      );
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Discard Unit
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Wastage Audit Log */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <FileWarning className="h-4 w-4 text-[#E11D48]" />
              <CardTitle>Wastage Audit Trail</CardTitle>
            </div>
            <span className="text-xs text-[#64748B] tabular-nums">
              {wastage.length} logged
            </span>
          </CardHeader>
          <CardContent className="space-y-3">
            {wastage.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="Zero wastage logged"
                description="Discarded blood units and audit reasons will appear here."
              />
            ) : (
              wastage.map((log) => (
                <div
                  key={log.id}
                  className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] border-l-4 border-l-[#E11D48]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0F172A]">
                      <span className="text-[#DC2626]">{log.blood_type}</span>{' '}
                      unit discarded
                    </span>
                    <span className="text-[11px] text-[#64748B] tabular-nums">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] mt-1">
                    Reason: <strong className="text-[#0F172A]">{log.reason}</strong>
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-1">
                    Logged by {log.discarded_by_name || 'Staff'}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Discard Modal */}
      <Modal
        open={Boolean(discardTarget)}
        onClose={() => setDiscardTarget(null)}
        title="Mark Unit as Discarded"
        description={
          discardTarget
            ? `Batch #${discardTarget.id} (${discardTarget.blood_type}) — permanently records wastage`
            : ''
        }
      >
        <form onSubmit={handleConfirmDiscard} className="space-y-4">
          <div>
            <FieldLabel htmlFor="waste-reason" required>
              Wastage Reason
            </FieldLabel>
            <textarea
              id="waste-reason"
              rows={3}
              className={textareaBaseClass}
              placeholder="e.g. Expired past shelf life, Damaged bag, Positive screening..."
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

import { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, Trash2 } from 'lucide-react';
import * as inventoryAPI from '../../api/inventory';
import { formatClinicalDate, formatClinicalDateTime } from '../../utils/date';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import StatusBadge, { BloodGroupTag } from '../../components/ui/StatusBadge';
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
        <div className="h-72 rounded-xl border border-[#E5E5E5] animate-pulse" />
        <div className="h-72 rounded-xl border border-[#E5E5E5] animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75]">
          Hemovigilance &amp; Audit
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1D20] tracking-tight mt-0.5">
          Expiry &amp; Wastage Monitoring
        </h1>
        <p className="text-xs text-[#6B6E75] mt-1">
          Units nearing expiry within 7 days and immutable wastage audit trail
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Expiry Alerts */}
        <Card>
          <CardHeader>
            <CardTitle>Expiry Alerts (Next 7 Days)</CardTitle>
            <StatusBadge
              status={expiring.length > 0 ? 'warning' : 'success'}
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
                  className="p-4 rounded-lg border border-[#E5E5E5] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <BloodGroupTag group={unit.blood_type} />
                      <span className="text-xs font-medium text-[#1C1D20]">
                        {unit.component_type || 'Whole Blood'}
                      </span>
                      <span className="font-mono text-xs text-[#6B6E75]">
                        #{unit.id}
                      </span>
                      <StatusBadge
                        status={unit.days_until_expiry <= 0 ? 'expired' : 'warning'}
                        label={
                          unit.days_until_expiry <= 0
                            ? 'Expired'
                            : `${Math.ceil(unit.days_until_expiry)}d left`
                        }
                      />
                    </div>
                    <p className="font-mono text-[11px] text-[#6B6E75] mt-1.5 tabular-nums">
                      Expires {formatClinicalDate(unit.expiry_date)} &middot;{' '}
                      {parseFloat(unit.units_available || 0).toFixed(0)} unit(s)
                    </p>
                  </div>
                  <Button
                    variant="dangerOutline"
                    size="xs"
                    onClick={() => {
                      setDiscardTarget(unit);
                      setDiscardReason(
                        unit.days_until_expiry <= 0 ? 'Expired' : ''
                      );
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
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
            <CardTitle>Wastage Audit Trail</CardTitle>
            <span className="font-mono text-[11px] text-[#6B6E75] tabular-nums">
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
                  className="p-4 rounded-lg bg-white border border-[#E5E5E5] border-l-[3px] border-l-[#DC2626]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BloodGroupTag group={log.blood_type} />
                      <span className="font-mono text-xs font-medium text-[#1C1D20] tabular-nums">
                        Batch #{log.inventory_id}
                      </span>
                      <span className="text-xs text-[#475569]">
                        {log.component_type || 'Whole Blood'}
                      </span>
                      <StatusBadge
                        status="discarded"
                        label={`${parseFloat(log.units_wasted || 0).toFixed(0)} unit(s) wasted`}
                      />
                    </div>
                    <span className="font-mono text-[11px] text-[#6B6E75] tabular-nums">
                      {formatClinicalDateTime(log.created_at)}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] mt-2">
                    Reason: <strong className="text-[#1C1D20]">{log.reason}</strong>
                  </p>
                  <p className="font-mono text-[11px] text-[#6B6E75] mt-1">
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

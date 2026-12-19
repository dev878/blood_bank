import { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, ClipboardList, Send } from 'lucide-react';
import * as requestAPI from '../../api/request';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import StatusBadge from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastProvider';
import { AlertBanner, FieldLabel, inputBaseClass } from '../../components/ui/FormControls';

const URGENCY_ACCENT = {
  critical: 'border-t-4 border-t-[#DC2626]',
  urgent: 'border-t-4 border-t-[#D97706]',
  routine: 'border-t-4 border-t-[#0284C7]',
};

export default function RequestsView() {
  const toast = useToast();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  const [fulfillTarget, setFulfillTarget] = useState(null);
  const [unitsProvided, setUnitsProvided] = useState('1');
  const [fulfillLoading, setFulfillLoading] = useState(false);
  const [fulfillError, setFulfillError] = useState('');

  const fetchRequests = useCallback(async () => {
    try {
      const res = await requestAPI.getAllRequests();
      setRequests(res.requests || []);
    } catch {
      toast.error('Failed to load hospital blood requests.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const openFulfillModal = (req) => {
    const pending = Math.max(1, (req.units_required || 0) - (req.units_fulfilled || 0));
    setFulfillTarget(req);
    setUnitsProvided(String(pending));
    setFulfillError('');
  };

  const handleFulfillSubmit = async (e) => {
    e.preventDefault();
    if (!fulfillTarget) return;

    const pendingUnits =
      (fulfillTarget.units_required || 0) - (fulfillTarget.units_fulfilled || 0);
    const num = parseInt(unitsProvided, 10);

    if (!Number.isInteger(num) || num <= 0) {
      setFulfillError('Enter a valid whole number of units.');
      return;
    }
    if (num > pendingUnits) {
      setFulfillError(`Cannot dispatch more than ${pendingUnits} pending unit(s).`);
      return;
    }

    setFulfillLoading(true);
    setFulfillError('');
    try {
      await requestAPI.fulfillRequest(fulfillTarget.id, { units_provided: num });
      toast.success(
        `Dispatched ${num} unit(s) of ${fulfillTarget.blood_group} to ${fulfillTarget.hospital_name || 'hospital'}.`
      );
      setFulfillTarget(null);
      fetchRequests();
    } catch (err) {
      setFulfillError(
        err.response?.data?.error || 'Insufficient stock or fulfillment error.'
      );
    } finally {
      setFulfillLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-56 rounded-xl bg-white border border-[#E2E8F0] animate-pulse"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
          Hospital Blood Requests
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Live demand broadcasts from connected hospitals — dispatch units via FIFO stock
        </p>
      </div>

      {requests.length === 0 ? (
        <Card>
          <EmptyState
            icon={ClipboardList}
            title="No active hospital requests"
            description="Incoming blood requests from partner hospitals will appear here."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {requests.map((req) => {
            const isFulfilled = req.status === 'fulfilled';
            const isCancelled = req.status === 'cancelled';
            const pendingUnits = Math.max(
              0,
              (req.units_required || 0) - (req.units_fulfilled || 0)
            );
            const isOverdue =
              new Date(req.required_by) < new Date() && !isFulfilled && !isCancelled;

            return (
              <Card
                key={req.id}
                className={[
                  'p-5 flex flex-col justify-between gap-4',
                  URGENCY_ACCENT[req.urgency] || URGENCY_ACCENT.routine,
                ].join(' ')}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-2xl font-bold text-[#DC2626] tabular-nums">
                        {req.blood_group}
                      </span>
                      <span className="ml-2 text-sm font-semibold text-[#475569] tabular-nums">
                        &times; {req.units_required} units
                      </span>
                    </div>
                    <StatusBadge status={req.urgency} />
                  </div>

                  <div>
                    <div className="text-sm font-semibold text-[#0F172A]">
                      {req.hospital_name || 'Connected Hospital'}
                    </div>
                    {(req.city || req.state) && (
                      <div className="text-xs text-[#64748B]">
                        {[req.city, req.state].filter(Boolean).join(', ')}
                      </div>
                    )}
                  </div>

                  {(req.patient_name || req.diagnosis) && (
                    <div className="text-xs text-[#475569] space-y-0.5">
                      {req.patient_name && (
                        <p>
                          Patient: <strong className="text-[#0F172A]">{req.patient_name}</strong>
                        </p>
                      )}
                      {req.diagnosis && (
                        <p className="truncate">Diagnosis: {req.diagnosis}</p>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                    <div>
                      <span className="text-[#64748B]">Status</span>
                      <div className="mt-1">
                        <StatusBadge status={req.status} />
                      </div>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Fulfilled</span>
                      <div className="mt-1 font-semibold text-[#0F172A] tabular-nums">
                        {req.units_fulfilled || 0} / {req.units_required}
                      </div>
                    </div>
                    <div className="col-span-2 pt-1 border-t border-[#E2E8F0]">
                      <span className="text-[#64748B]">Required By: </span>
                      <span
                        className={[
                          'font-semibold tabular-nums',
                          isOverdue ? 'text-[#DC2626]' : 'text-[#0F172A]',
                        ].join(' ')}
                      >
                        {new Date(req.required_by).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  {!isFulfilled && !isCancelled ? (
                    <Button
                      variant="primary"
                      fullWidth
                      onClick={() => openFulfillModal(req)}
                    >
                      <Send className="h-3.5 w-3.5" />
                      Dispatch / Fulfill ({pendingUnits} pending)
                    </Button>
                  ) : isFulfilled ? (
                    <div className="h-10 rounded-lg border border-emerald-200 bg-emerald-50 text-[#059669] text-xs font-semibold flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" />
                      Fully Fulfilled
                    </div>
                  ) : (
                    <div className="h-10 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B] text-xs font-medium flex items-center justify-center">
                      Cancelled by Hospital
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Fulfill Request Modal */}
      <Modal
        open={Boolean(fulfillTarget)}
        onClose={() => setFulfillTarget(null)}
        title="Dispatch Blood Units"
        description={
          fulfillTarget
            ? `${fulfillTarget.hospital_name || 'Hospital'} — ${fulfillTarget.blood_group}`
            : ''
        }
      >
        {fulfillError && (
          <AlertBanner tone="error" className="mb-4">
            {fulfillError}
          </AlertBanner>
        )}

        <form onSubmit={handleFulfillSubmit} className="space-y-4">
          {fulfillTarget && (
            <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs flex justify-between">
              <span className="text-[#64748B]">Remaining Units Needed</span>
              <span className="font-bold text-[#0F172A] tabular-nums">
                {Math.max(
                  0,
                  (fulfillTarget.units_required || 0) -
                    (fulfillTarget.units_fulfilled || 0)
                )}
              </span>
            </div>
          )}

          <div>
            <FieldLabel htmlFor="fulfill-units" required>
              Units to Dispatch
            </FieldLabel>
            <input
              id="fulfill-units"
              type="number"
              className={`${inputBaseClass} tabular-nums`}
              min={1}
              max={
                fulfillTarget
                  ? Math.max(
                      1,
                      (fulfillTarget.units_required || 0) -
                        (fulfillTarget.units_fulfilled || 0)
                    )
                  : 1
              }
              step={1}
              value={unitsProvided}
              onChange={(e) => setUnitsProvided(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setFulfillTarget(null)}
              disabled={fulfillLoading}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={fulfillLoading}>
              {fulfillLoading ? 'Dispatching...' : 'Confirm Dispatch'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

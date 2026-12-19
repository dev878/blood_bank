import { useState, useEffect, useCallback } from 'react';
import {
  BookmarkCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Lock,
  Send,
  X,
} from 'lucide-react';
import * as requestAPI from '../../api/request';
import * as inventoryAPI from '../../api/inventory';
import { formatClinicalDateTime, formatCountdown } from '../../utils/date';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import StatusBadge, { BloodGroupTag } from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastProvider';
import { AlertBanner, FieldLabel, inputBaseClass } from '../../components/ui/FormControls';

const URGENCY_ACCENT = {
  critical: 'border-t-[3px] border-t-[#DC2626]',
  urgent: 'border-t-[3px] border-t-[#D97706]',
  routine: 'border-t-[3px] border-t-[#1C1D20]',
};

export default function RequestsView() {
  const toast = useToast();

  const [requests, setRequests] = useState([]);
  const [inventoryBatches, setInventoryBatches] = useState([]);
  const [loading, setLoading] = useState(true);

  // Live SLA clock
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  // Fulfill / Dispatch modal
  const [fulfillTarget, setFulfillTarget] = useState(null);
  const [unitsProvided, setUnitsProvided] = useState('1');
  const [fulfillLoading, setFulfillLoading] = useState(false);
  const [fulfillError, setFulfillError] = useState('');

  // Cross-Match Reserve modal
  const [reserveTarget, setReserveTarget] = useState(null);
  const [reserveUnits, setReserveUnits] = useState('1');
  const [reserveLoading, setReserveLoading] = useState(false);
  const [reserveError, setReserveError] = useState('');
  const [releasingResId, setReleasingResId] = useState(null);

  // Dispatch Traceability Drawer
  const [traceTarget, setTraceTarget] = useState(null);
  const [dispatches, setDispatches] = useState([]);
  const [traceLoading, setTraceLoading] = useState(false);

  const fetchRequests = useCallback(async () => {
    try {
      const [reqRes, invRes] = await Promise.allSettled([
        requestAPI.getAllRequests(),
        inventoryAPI.getInventory({ status: 'all' }),
      ]);

      if (reqRes.status === 'fulfilled') {
        setRequests(reqRes.value.requests || []);
      } else {
        toast.error('Failed to load hospital blood requests.');
      }

      if (invRes.status === 'fulfilled') {
        setInventoryBatches(invRes.value.inventory || []);
      }
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  useEffect(() => {
    if (!traceTarget) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') setTraceTarget(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [traceTarget]);

  const getMatchingStockStats = (req) => {
    if (!req) return { available: 0, reserved: 0 };
    const reqComp = req.component_type || 'Whole Blood';
    const matching = inventoryBatches.filter(
      (b) =>
        b.blood_type === req.blood_group &&
        (b.component_type || 'Whole Blood') === reqComp &&
        new Date(b.expiry_date) > new Date()
    );
    const available = matching
      .filter((b) => b.status === 'available')
      .reduce((s, b) => s + Number(b.units_available || 0), 0);
    const reserved = matching
      .filter((b) => b.status === 'reserved' || Number(b.units_reserved || 0) > 0)
      .reduce((s, b) => s + Number(b.units_reserved || 0), 0);
    return { available, reserved };
  };

  const openFulfillModal = (req) => {
    const pending = Math.max(
      1,
      (req.units_required || 0) - (req.units_fulfilled || 0)
    );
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
        `Dispatched ${num} unit(s) of ${fulfillTarget.blood_group} (${fulfillTarget.component_type || 'Whole Blood'}) to ${fulfillTarget.hospital_name || 'hospital'}.`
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

  const openReserveModal = (req) => {
    const remainingUnreserved = Math.max(
      1,
      Number(req.units_required || 0) -
        Number(req.units_fulfilled || 0) -
        Number(req.units_reserved || 0)
    );
    setReserveTarget(req);
    setReserveUnits(String(remainingUnreserved));
    setReserveError('');
  };

  const handleReserveSubmit = async (e) => {
    e.preventDefault();
    if (!reserveTarget) return;
    const num = parseInt(reserveUnits, 10);
    if (!Number.isInteger(num) || num <= 0) {
      setReserveError('Enter a valid whole number of units to reserve.');
      return;
    }

    setReserveLoading(true);
    setReserveError('');
    try {
      await requestAPI.reserveUnits(reserveTarget.id, { units: num });
      toast.success(
        `Reserved ${num} compatible FIFO unit(s) for request #${reserveTarget.id}.`
      );
      setReserveTarget(null);
      fetchRequests();
    } catch (err) {
      setReserveError(
        err.response?.data?.error || 'Unable to reserve units for cross-match.'
      );
    } finally {
      setReserveLoading(false);
    }
  };

  const handleReleaseReservation = async (reqId, resId) => {
    setReleasingResId(resId);
    try {
      await requestAPI.releaseReservation(reqId, resId);
      toast.info(`Released cross-match reservation #${resId}.`);
      fetchRequests();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to release reservation.');
    } finally {
      setReleasingResId(null);
    }
  };

  const handleOpenTraceability = async (req) => {
    setTraceTarget(req);
    setTraceLoading(true);
    setDispatches([]);
    try {
      const res = await requestAPI.getDispatches(req.id);
      setDispatches(res.dispatches || []);
    } catch {
      toast.error('Failed to load dispatch traceability log.');
    } finally {
      setTraceLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-64 rounded-xl border border-[#E5E5E5] animate-pulse"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75]">
          Hospital Fulfillment Queue
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1D20] tracking-tight mt-0.5">
          Hospital Blood Requests
        </h1>
        <p className="text-xs text-[#6B6E75] mt-1">
          Cross-match reserve FIFO stock, monitor urgency SLA deadlines, and dispatch units with full batch traceability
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
            const isActive = !isFulfilled && !isCancelled;
            const pendingUnits = Math.max(
              0,
              (req.units_required || 0) - (req.units_fulfilled || 0)
            );
            const sla = formatCountdown(req.required_by, nowMs);
            const isOverdueLocked = isActive && sla.expired;
            const stock = getMatchingStockStats(req);
            const reservations = Array.isArray(req.reservations)
              ? req.reservations
              : [];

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
                    <div className="flex items-center gap-2 flex-wrap">
                      <BloodGroupTag group={req.blood_group} />
                      <span className="text-xs font-medium text-[#1C1D20]">
                        {req.component_type || 'Whole Blood'}
                      </span>
                      <span className="font-mono text-xs text-[#6B6E75] tabular-nums">
                        &times; {req.units_required}u
                      </span>
                    </div>
                    <StatusBadge status={req.urgency} />
                  </div>

                  <div>
                    <div className="font-display text-sm font-semibold text-[#1C1D20]">
                      {req.hospital_name || 'Connected Hospital'}
                    </div>
                    {(req.city || req.state) && (
                      <div className="text-xs text-[#6B6E75]">
                        {[req.city, req.state].filter(Boolean).join(', ')}
                      </div>
                    )}
                  </div>

                  {(req.patient_name || req.diagnosis) && (
                    <div className="text-xs text-[#475569] space-y-0.5">
                      {req.patient_name && (
                        <p>
                          Patient:{' '}
                          <strong className="text-[#1C1D20]">
                            {req.patient_name}
                          </strong>
                        </p>
                      )}
                      {req.diagnosis && (
                        <p className="truncate">Diagnosis: {req.diagnosis}</p>
                      )}
                    </div>
                  )}

                  {/* Clinical SLA & Stock Ledger */}
                  <div className="p-3 rounded-lg bg-[#F3F4F6] border border-[#E5E5E5] space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge status={req.status} />
                      <span className="font-mono text-xs font-medium text-[#1C1D20] tabular-nums">
                        {req.units_fulfilled || 0} / {req.units_required} dispatched
                      </span>
                    </div>

                    <div className="pt-2 border-t border-[#E5E5E5] flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#6B6E75]">
                        <Clock className="h-3 w-3" />
                        SLA
                      </span>
                      {isOverdueLocked ? (
                        <StatusBadge
                          status="overdue"
                          label={`Expired · ${sla.label}`}
                        />
                      ) : (
                        <span
                          className={[
                            'font-mono text-[11px] tabular-nums',
                            sla.urgent ? 'text-[#D97706] font-medium' : 'text-[#1C1D20]',
                          ].join(' ')}
                        >
                          {isFulfilled || isCancelled
                            ? formatClinicalDateTime(req.required_by)
                            : sla.label}
                        </span>
                      )}
                    </div>

                    {isActive && (
                      <div className="pt-2 border-t border-[#E5E5E5] flex items-center justify-between font-mono text-[11px] text-[#475569] tabular-nums">
                        <span>Stock Avail: {stock.available}u</span>
                        <span>Reserved: {stock.reserved}u</span>
                      </div>
                    )}
                  </div>

                  {/* Active Cross-Match Reservations */}
                  {reservations.length > 0 && (
                    <div className="border border-[#E5E5E5] rounded-lg divide-y divide-[#E5E5E5] text-xs">
                      {reservations.map((resItem) => (
                        <div
                          key={resItem.id}
                          className="px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="font-mono text-[11px] text-[#1C1D20] tabular-nums">
                            Batch #{resItem.inventory_id} · {resItem.units_reserved}u reserved
                          </div>
                          <button
                            type="button"
                            disabled={releasingResId === resItem.id}
                            onClick={() =>
                              handleReleaseReservation(req.id, resItem.id)
                            }
                            className="font-mono text-[10px] text-[#DC2626] hover:underline cursor-pointer disabled:opacity-50"
                          >
                            {releasingResId === resItem.id ? 'Releasing...' : 'Release'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  {isOverdueLocked ? (
                    <div className="h-10 rounded-lg border border-[#E5E5E5] bg-[#F3F4F6] text-[#DC2626] font-mono text-xs flex items-center justify-center gap-1.5">
                      <Lock className="h-3.5 w-3.5" />
                      Overdue Lock — Dispatch Rejected
                    </div>
                  ) : isActive ? (
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={
                          Math.max(
                            0,
                            Number(req.units_required || 0) -
                              Number(req.units_fulfilled || 0) -
                              Number(req.units_reserved || 0)
                          ) === 0
                        }
                        onClick={() => openReserveModal(req)}
                      >
                        <BookmarkCheck className="h-3.5 w-3.5" />
                        Reserve
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => openFulfillModal(req)}
                      >
                        <Send className="h-3.5 w-3.5" />
                        Dispatch ({pendingUnits})
                      </Button>
                    </div>
                  ) : isFulfilled ? (
                    <div className="h-9 rounded-lg border border-[#E5E5E5] bg-[#F3F4F6] text-[#059669] font-mono text-xs flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Fully Fulfilled
                    </div>
                  ) : (
                    <div className="h-9 rounded-lg border border-[#E5E5E5] bg-[#F3F4F6] text-[#6B6E75] font-mono text-xs flex items-center justify-center">
                      Cancelled by Hospital
                    </div>
                  )}

                  <Button
                    variant="ghost"
                    size="xs"
                    fullWidth
                    onClick={() => handleOpenTraceability(req)}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Dispatch Traceability Log
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Cross-Match Reserve Modal */}
      <Modal
        open={Boolean(reserveTarget)}
        onClose={() => setReserveTarget(null)}
        title="Cross-Match Reserve Units"
        description={
          reserveTarget
            ? `${reserveTarget.hospital_name || 'Hospital'} — ${reserveTarget.blood_group} (${reserveTarget.component_type || 'Whole Blood'})`
            : ''
        }
      >
        {reserveError && (
          <AlertBanner tone="error" className="mb-4">
            {reserveError}
          </AlertBanner>
        )}

        <form onSubmit={handleReserveSubmit} className="space-y-4">
          {reserveTarget && (
            <div className="p-3 rounded-lg bg-[#F3F4F6] border border-[#E5E5E5] text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-[#6B6E75]">Matching Available Stock</span>
                <span className="font-mono font-medium text-[#1C1D20] tabular-nums">
                  {getMatchingStockStats(reserveTarget).available} unit(s)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B6E75]">Remaining Unreserved Demand</span>
                <span className="font-mono font-medium text-[#1C1D20] tabular-nums">
                  {Math.max(
                    0,
                    Number(reserveTarget.units_required || 0) -
                      Number(reserveTarget.units_fulfilled || 0) -
                      Number(reserveTarget.units_reserved || 0)
                  )}{' '}
                  unit(s)
                </span>
              </div>
            </div>
          )}

          <div>
            <FieldLabel htmlFor="reserve-units" required>
              Units to Reserve (FIFO)
            </FieldLabel>
            <input
              id="reserve-units"
              type="number"
              className={`${inputBaseClass} font-mono tabular-nums`}
              min={1}
              max={
                reserveTarget
                  ? Math.max(
                      1,
                      Number(reserveTarget.units_required || 0) -
                        Number(reserveTarget.units_fulfilled || 0) -
                        Number(reserveTarget.units_reserved || 0)
                    )
                  : 1
              }
              step={1}
              value={reserveUnits}
              onChange={(e) => setReserveUnits(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setReserveTarget(null)}
              disabled={reserveLoading}
            >
              Cancel
            </Button>
            <Button type="submit" variant="dark" loading={reserveLoading}>
              {reserveLoading ? 'Reserving...' : 'Reserve FIFO Units'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Fulfill / Dispatch Request Modal */}
      <Modal
        open={Boolean(fulfillTarget)}
        onClose={() => setFulfillTarget(null)}
        title="Dispatch Blood Units"
        description={
          fulfillTarget
            ? `${fulfillTarget.hospital_name || 'Hospital'} — ${fulfillTarget.blood_group} (${fulfillTarget.component_type || 'Whole Blood'})`
            : ''
        }
      >
        {fulfillError && (
          <AlertBanner tone="error" className="mb-4">
            {fulfillError}
          </AlertBanner>
        )}

        <form onSubmit={handleFulfillSubmit} className="space-y-4">
          {fulfillTarget && (() => {
            const stock = getMatchingStockStats(fulfillTarget);
            const remaining = Math.max(
              0,
              (fulfillTarget.units_required || 0) -
                (fulfillTarget.units_fulfilled || 0)
            );
            return (
              <div className="p-3.5 rounded-lg bg-[#F3F4F6] border border-[#E5E5E5] text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#6B6E75]">Remaining Units Needed</span>
                  <span className="font-mono font-medium text-[#1C1D20] tabular-nums">
                    {remaining}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B6E75]">Available Matching Stock</span>
                  <span className="font-mono font-medium text-[#059669] tabular-nums">
                    {stock.available}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B6E75]">Reserved Matching Stock</span>
                  <span className="font-mono font-medium text-[#D97706] tabular-nums">
                    {stock.reserved}
                  </span>
                </div>
              </div>
            );
          })()}

          <div>
            <FieldLabel htmlFor="fulfill-units" required>
              Units to Dispatch
            </FieldLabel>
            <input
              id="fulfill-units"
              type="number"
              className={`${inputBaseClass} font-mono tabular-nums`}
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

      {/* Dispatch Traceability Drawer */}
      {traceTarget && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#1C1D20]/45 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Dispatch Traceability"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTraceTarget(null);
          }}
        >
          <div className="w-full max-w-md bg-[#1C1D20] text-white h-full border-l border-[#2E3036] shadow-[var(--shadow-elevated)] flex flex-col">
            <div className="px-6 py-5 border-b border-[#2E3036] flex items-center justify-between gap-3">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6B6E75]">
                  Batch Traceability // REQ #{traceTarget.id}
                </span>
                <h2 className="font-display text-base font-semibold text-white mt-0.5">
                  {traceTarget.blood_group} · {traceTarget.component_type || 'Whole Blood'}
                </h2>
                <p className="text-xs text-[#9CA3AF] mt-0.5">
                  {traceTarget.hospital_name || 'Connected Hospital'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTraceTarget(null)}
                aria-label="Close traceability drawer"
                className="p-2 rounded-full border border-[#2E3036] text-white/70 hover:text-white hover:border-white/30 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#2E3036]">
              {traceLoading ? (
                <div className="p-8 text-center font-mono text-xs text-[#6B6E75]">
                  Loading dispatch records...
                </div>
              ) : dispatches.length === 0 ? (
                <div className="p-10 text-center">
                  <FileText className="h-5 w-5 text-[#6B6E75] mx-auto mb-3" />
                  <p className="text-sm font-medium text-white">No dispatches logged</p>
                  <p className="text-xs text-[#6B6E75] mt-1">
                    Batch IDs and operator audit timestamps will appear here once units are dispatched.
                  </p>
                </div>
              ) : (
                dispatches.map((d, idx) => (
                  <div key={d.id || idx} className="px-6 py-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-white font-medium">
                        {String(idx + 1).padStart(2, '0')} / Batch #{d.inventory_id}
                      </span>
                      <span className="font-mono text-xs text-[#059669]">
                        {d.units_dispatched} unit(s)
                      </span>
                    </div>
                    <p className="text-xs text-[#9CA3AF]">
                      {d.component_type || traceTarget.component_type || 'Whole Blood'}
                      {d.dispatched_by_name ? ` · By ${d.dispatched_by_name}` : ''}
                    </p>
                    <p className="font-mono text-[10px] text-[#6B6E75] tabular-nums">
                      {formatClinicalDateTime(d.created_at || d.dispatched_at)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

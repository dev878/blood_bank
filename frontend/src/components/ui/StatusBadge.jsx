const STATUS_STYLES = {
  // Donor statuses
  eligible: 'bg-emerald-50 text-[#059669] border-emerald-200',
  pending_review: 'bg-amber-50 text-[#D97706] border-amber-200',
  deferred: 'bg-rose-50 text-[#E11D48] border-rose-200',
  inactive: 'bg-slate-100 text-[#64748B] border-[#E2E8F0]',

  // Inventory statuses
  available: 'bg-emerald-50 text-[#059669] border-emerald-200',
  reserved: 'bg-sky-50 text-[#0284C7] border-sky-200',
  dispatched: 'bg-slate-100 text-[#475569] border-[#E2E8F0]',
  expired: 'bg-rose-50 text-[#E11D48] border-rose-200',
  discarded: 'bg-rose-50 text-[#E11D48] border-rose-200',

  // Request statuses
  pending: 'bg-amber-50 text-[#D97706] border-amber-200',
  partially_fulfilled: 'bg-sky-50 text-[#0284C7] border-sky-200',
  fulfilled: 'bg-emerald-50 text-[#059669] border-emerald-200',
  cancelled: 'bg-slate-100 text-[#64748B] border-[#E2E8F0]',

  // Urgency levels
  routine: 'bg-sky-50 text-[#0284C7] border-sky-200',
  urgent: 'bg-amber-50 text-[#D97706] border-amber-200',
  critical: 'bg-[#FEF2F2] text-[#DC2626] border-red-200',

  // Generic tones
  success: 'bg-emerald-50 text-[#059669] border-emerald-200',
  warning: 'bg-amber-50 text-[#D97706] border-amber-200',
  danger: 'bg-rose-50 text-[#E11D48] border-rose-200',
  info: 'bg-sky-50 text-[#0284C7] border-sky-200',
  neutral: 'bg-slate-100 text-[#64748B] border-[#E2E8F0]',
};

export default function StatusBadge({ status, label, className = '' }) {
  const key = String(status || 'neutral').toLowerCase();
  const styles = STATUS_STYLES[key] || STATUS_STYLES.neutral;
  const display =
    label ||
    String(status || '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span
      className={[
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap',
        styles,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {display}
    </span>
  );
}

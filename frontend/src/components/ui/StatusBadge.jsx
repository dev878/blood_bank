const DOT_TONES = {
  // Emerald (#059669)
  eligible: 'bg-[#059669]',
  available: 'bg-[#059669]',
  cleared: 'bg-[#059669]',
  passed: 'bg-[#059669]',
  fulfilled: 'bg-[#059669]',
  success: 'bg-[#059669]',

  // Amber (#D97706)
  pending_review: 'bg-[#D97706]',
  pending: 'bg-[#D97706]',
  partially_fulfilled: 'bg-[#D97706]',
  reserved: 'bg-[#D97706]',
  quarantine: 'bg-[#D97706]',
  urgent: 'bg-[#D97706]',
  warning: 'bg-[#D97706]',

  // Crimson (#DC2626)
  deferred: 'bg-[#DC2626]',
  critical: 'bg-[#DC2626]',
  expired: 'bg-[#DC2626]',
  discarded: 'bg-[#DC2626]',
  reactive: 'bg-[#DC2626]',
  overdue: 'bg-[#DC2626]',
  danger: 'bg-[#DC2626]',

  // Muted (#6B6E75)
  inactive: 'bg-[#6B6E75]',
  dispatched: 'bg-[#6B6E75]',
  cancelled: 'bg-[#6B6E75]',
  routine: 'bg-[#6B6E75]',
  info: 'bg-[#6B6E75]',
  neutral: 'bg-[#6B6E75]',
};

export function BloodGroupTag({ group, className = '' }) {
  return (
    <span
      className={[
        'inline-flex items-center justify-center rounded border border-[#E5E5E5] bg-[#F3F4F6] px-2 py-0.5 font-mono text-xs font-medium text-[#1C1D20] tabular-nums whitespace-nowrap',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {group || '—'}
    </span>
  );
}

export default function StatusBadge({ status, label, className = '' }) {
  const key = String(status || 'neutral').toLowerCase();
  const dotClass = DOT_TONES[key] || DOT_TONES.neutral;
  const display =
    label ||
    String(status || '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E5] bg-white px-2.5 py-0.5 font-mono text-[11px] text-[#1C1D20] whitespace-nowrap',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className={['h-1.5 w-1.5 rounded-full shrink-0', dotClass].join(' ')} />
      <span>{display}</span>
    </span>
  );
}

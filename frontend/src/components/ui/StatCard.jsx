export function LedgerStrip({ items = [], cols = 4, className = '' }) {
  const colClass =
    cols === 3
      ? 'lg:grid-cols-3'
      : cols === 2
        ? 'lg:grid-cols-2'
        : 'lg:grid-cols-4';

  return (
    <div
      className={[
        'border-y border-[#E5E5E5] bg-white grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E5E5]',
        colClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {items.map((item, idx) => (
        <LedgerCell
          key={item.eyebrow || idx}
          index={item.index ?? String(idx + 1).padStart(2, '0')}
          eyebrow={item.eyebrow}
          value={item.value}
          sublabel={item.sublabel}
          tone={item.tone}
        />
      ))}
    </div>
  );
}

export function LedgerCell({ index, eyebrow, value, sublabel, tone = 'default' }) {
  const valueTone =
    tone === 'crimson'
      ? 'text-[#DC2626]'
      : tone === 'emerald'
        ? 'text-[#059669]'
        : tone === 'amber'
          ? 'text-[#D97706]'
          : 'text-[#1C1D20]';

  const formattedEyebrow = index ? `${index} / ${eyebrow}` : eyebrow;

  return (
    <div className="py-5 px-4 sm:px-5 first:pl-0 last:pr-0 min-w-0">
      <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75] truncate">
        {formattedEyebrow}
      </p>
      <p
        className={[
          'mt-2 font-display text-2xl sm:text-[28px] font-semibold tracking-tight tabular-nums leading-none',
          valueTone,
        ].join(' ')}
      >
        {value}
      </p>
      {sublabel && (
        <p className="mt-2 text-xs text-[#6B6E75] truncate">{sublabel}</p>
      )}
    </div>
  );
}

export default function StatCard({ label, value, sublabel, tone = 'default', className = '' }) {
  return (
    <div
      className={[
        'border border-[#E5E5E5] bg-white rounded-xl p-5 shadow-none',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <LedgerCell eyebrow={label} value={value} sublabel={sublabel} tone={tone} />
    </div>
  );
}

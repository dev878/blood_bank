import Card from './Card';

const TONE_STYLES = {
  crimson: 'text-[#DC2626] bg-[#FEF2F2] border-red-100',
  emerald: 'text-[#059669] bg-emerald-50 border-emerald-100',
  amber: 'text-[#D97706] bg-amber-50 border-amber-100',
  info: 'text-[#0284C7] bg-sky-50 border-sky-100',
  slate: 'text-[#475569] bg-[#F1F5F9] border-[#E2E8F0]',
};

const VALUE_TONES = {
  crimson: 'text-[#DC2626]',
  emerald: 'text-[#059669]',
  amber: 'text-[#D97706]',
  info: 'text-[#0284C7]',
  slate: 'text-[#0F172A]',
};

export default function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = 'slate',
  className = '',
}) {
  return (
    <Card className={['p-5', className].filter(Boolean).join(' ')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-[#64748B]">
            {label}
          </p>
          <p
            className={[
              'mt-2 text-2xl font-bold tracking-tight tabular-nums',
              VALUE_TONES[tone] || VALUE_TONES.slate,
            ].join(' ')}
          >
            {value}
          </p>
          {sublabel && (
            <p className="mt-1 text-xs text-[#64748B] truncate">{sublabel}</p>
          )}
        </div>
        {Icon && (
          <div
            className={[
              'h-9 w-9 rounded-lg border flex items-center justify-center shrink-0',
              TONE_STYLES[tone] || TONE_STYLES.slate,
            ].join(' ')}
          >
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
    </Card>
  );
}

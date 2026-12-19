import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

export const inputBaseClass =
  'w-full h-10 px-3.5 rounded-lg border border-[#E5E5E5] bg-white text-sm text-[#1C1D20] placeholder:text-[#6B6E75] transition-colors focus:outline-none focus:border-[#1C1D20] focus:ring-1 focus:ring-[#1C1D20]/15 disabled:bg-[#F3F4F6] disabled:text-[#6B6E75]';

export const selectBaseClass =
  'w-full h-10 px-3 rounded-lg border border-[#E5E5E5] bg-white text-sm text-[#1C1D20] transition-colors focus:outline-none focus:border-[#1C1D20] focus:ring-1 focus:ring-[#1C1D20]/15 disabled:bg-[#F3F4F6] disabled:text-[#6B6E75]';

export const textareaBaseClass =
  'w-full px-3.5 py-2.5 rounded-lg border border-[#E5E5E5] bg-white text-sm text-[#1C1D20] placeholder:text-[#6B6E75] transition-colors focus:outline-none focus:border-[#1C1D20] focus:ring-1 focus:ring-[#1C1D20]/15';

export function FieldLabel({ htmlFor, required, children, className = '' }) {
  return (
    <label
      htmlFor={htmlFor}
      className={[
        'block font-mono text-[11px] uppercase tracking-[0.06em] text-[#6B6E75] mb-1.5',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
      {required && <span className="text-[#DC2626] ml-1">*</span>}
    </label>
  );
}

export function AlertBanner({ tone = 'error', title, children, action, className = '' }) {
  const styles = {
    error: 'border-[#E5E5E5] border-l-[3px] border-l-[#DC2626] bg-white text-[#1C1D20]',
    warning: 'border-[#E5E5E5] border-l-[3px] border-l-[#D97706] bg-white text-[#1C1D20]',
    success: 'border-[#E5E5E5] border-l-[3px] border-l-[#059669] bg-white text-[#1C1D20]',
    info: 'border-[#E5E5E5] border-l-[3px] border-l-[#1C1D20] bg-[#F3F4F6] text-[#1C1D20]',
  };

  const Icon =
    tone === 'success' ? CheckCircle2 : tone === 'info' ? Info : AlertCircle;
  const iconColor =
    tone === 'success'
      ? 'text-[#059669]'
      : tone === 'info'
        ? 'text-[#1C1D20]'
        : tone === 'warning'
          ? 'text-[#D97706]'
          : 'text-[#DC2626]';

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={[
        'flex items-start gap-2.5 px-3.5 py-3 rounded-lg border text-xs leading-relaxed',
        styles[tone] || styles.error,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <Icon className={['h-4 w-4 shrink-0 mt-0.5', iconColor].join(' ')} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold text-[#1C1D20] mb-0.5">{title}</p>}
        <div className="text-[#475569]">{children}</div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

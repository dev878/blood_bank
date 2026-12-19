import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

export const inputBaseClass =
  'w-full h-10 px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition-colors focus:outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-red-600/15 disabled:bg-[#F1F5F9] disabled:text-[#64748B]';

export const selectBaseClass =
  'w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] transition-colors focus:outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-red-600/15 disabled:bg-[#F1F5F9]';

export const textareaBaseClass =
  'w-full px-3.5 py-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition-colors focus:outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-red-600/15';

export function FieldLabel({ htmlFor, required, children, className = '' }) {
  return (
    <label
      htmlFor={htmlFor}
      className={['block text-xs font-medium text-[#475569] mb-1.5', className]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
      {required && <span className="text-[#DC2626] ml-0.5">*</span>}
    </label>
  );
}

export function AlertBanner({ tone = 'error', title, children, className = '' }) {
  const styles = {
    error: 'bg-rose-50 border-rose-200 text-rose-900',
    warning: 'bg-amber-50 border-amber-200 text-amber-900',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    info: 'bg-sky-50 border-sky-200 text-sky-900',
  };

  const Icon =
    tone === 'success' ? CheckCircle2 : tone === 'info' ? Info : AlertCircle;
  const iconColor =
    tone === 'success'
      ? 'text-[#059669]'
      : tone === 'info'
        ? 'text-[#0284C7]'
        : tone === 'warning'
          ? 'text-[#D97706]'
          : 'text-[#E11D48]';

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={[
        'flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border text-xs leading-relaxed',
        styles[tone] || styles.error,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <Icon className={['h-4 w-4 shrink-0 mt-0.5', iconColor].join(' ')} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

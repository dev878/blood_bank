import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary:
    'bg-[#DC2626] text-white hover:bg-[#991B1B] border border-transparent focus-visible:ring-[#DC2626]',
  dark:
    'bg-[#1C1D20] text-white hover:bg-[#2E3036] border border-transparent focus-visible:ring-[#1C1D20]',
  secondary:
    'bg-white text-[#1C1D20] border border-[#E5E5E5] hover:border-[#1C1D20] hover:bg-[#F3F4F6] focus-visible:ring-[#1C1D20]',
  ghost:
    'bg-transparent text-[#475569] border border-transparent hover:bg-[#F3F4F6] hover:text-[#1C1D20] focus-visible:ring-[#1C1D20]',
  danger:
    'bg-[#DC2626] text-white hover:bg-[#991B1B] border border-transparent focus-visible:ring-[#DC2626]',
  dangerOutline:
    'bg-white text-[#DC2626] border border-[#E5E5E5] hover:border-[#DC2626] hover:bg-[#F3F4F6] focus-visible:ring-[#DC2626]',
  success:
    'bg-[#1C1D20] text-white hover:bg-[#059669] border border-transparent focus-visible:ring-[#059669]',
};

const SIZE_CLASSES = {
  xs: 'h-7 px-2.5 text-xs rounded-md gap-1.5',
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-10 px-4 text-sm rounded-lg gap-2',
  lg: 'h-11 px-5 text-sm rounded-lg gap-2',
};

export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  type = 'button',
  className = '',
  children,
  ...props
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={[
        'inline-flex items-center justify-center font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        fullWidth ? 'w-full' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
}

import { useEffect, useId } from 'react';
import { X } from 'lucide-react';

// Track open modal IDs so Escape closes only the topmost modal cleanly.
const openModalStack = [];

export default function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidth = 'max-w-lg',
}) {
  const modalId = useId();

  useEffect(() => {
    if (!open) return undefined;
    openModalStack.push(modalId);

    const handleKey = (e) => {
      if (e.key === 'Escape') {
        const topId = openModalStack[openModalStack.length - 1];
        if (topId === modalId) {
          onClose?.();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      const idx = openModalStack.lastIndexOf(modalId);
      if (idx !== -1) openModalStack.splice(idx, 1);
    };
  }, [open, onClose, modalId]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1C1D20]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`modal-title-${modalId}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={[
          'w-full bg-white rounded-xl border border-[#E5E5E5] shadow-[var(--shadow-elevated)] overflow-hidden flex flex-col max-h-[90dvh]',
          maxWidth,
        ].join(' ')}
      >
        <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id={`modal-title-${modalId}`}
              className="font-display text-base font-semibold text-[#1C1D20] tracking-tight"
            >
              {title}
            </h2>
            {description && (
              <p className="text-xs text-[#6B6E75] mt-0.5">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-[#6B6E75] hover:text-[#1C1D20] hover:bg-[#F3F4F6] transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto">{children}</div>

        {footer && (
          <div className="px-5 py-3.5 bg-[#F3F4F6] border-t border-[#E5E5E5] flex items-center justify-end gap-2.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

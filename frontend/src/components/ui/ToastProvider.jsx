import { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ title, message, type = 'info', duration = 4000 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, title, message, type }]);
      if (duration > 0) {
        setTimeout(() => dismiss(id), duration);
      }
      return id;
    },
    [dismiss]
  );

  const toast = {
    success: (message, title) => showToast({ type: 'success', message, title }),
    error: (message, title) => showToast({ type: 'error', message, title }),
    info: (message, title) => showToast({ type: 'info', message, title }),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        className="no-print fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        {toasts.map((t) => {
          const Icon =
            t.type === 'success'
              ? CheckCircle2
              : t.type === 'error'
                ? AlertCircle
                : Info;
          const borderTone =
            t.type === 'success'
              ? 'border-l-[3px] border-l-[#059669]'
              : t.type === 'error'
                ? 'border-l-[3px] border-l-[#DC2626]'
                : 'border-l-[3px] border-l-[#1C1D20]';
          const iconTone =
            t.type === 'success'
              ? 'text-[#059669]'
              : t.type === 'error'
                ? 'text-[#DC2626]'
                : 'text-[#1C1D20]';

          return (
            <div
              key={t.id}
              className={[
                'pointer-events-auto bg-white border border-[#E5E5E5] rounded-lg shadow-[var(--shadow-elevated)] p-3.5 flex items-start gap-3',
                borderTone,
              ].join(' ')}
            >
              <Icon className={['h-4 w-4 shrink-0 mt-0.5', iconTone].join(' ')} />
              <div className="min-w-0 flex-1">
                {t.title && (
                  <p className="text-xs font-semibold text-[#1C1D20]">{t.title}</p>
                )}
                <p className="text-xs text-[#475569] leading-relaxed">{t.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="p-0.5 rounded text-[#6B6E75] hover:text-[#1C1D20] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}

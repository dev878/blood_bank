import { useEffect } from 'react';
import { Bell, Check, CheckCheck, Trash2, X } from 'lucide-react';
import { formatClinicalDateTime } from '../../utils/date';

export function NotificationBell({ unreadCount = 0, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
      className="relative p-2 rounded-lg text-[#475569] hover:text-[#1C1D20] hover:bg-[#F3F4F6] transition-colors cursor-pointer"
    >
      <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
      {unreadCount > 0 && (
        <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#DC2626] text-white font-mono text-[9px] font-medium flex items-center justify-center tabular-nums leading-none">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
}

export default function NotificationDrawer({
  open,
  onClose,
  notifications = [],
  unreadCount = 0,
  loading = false,
  onMarkRead,
  onMarkAllRead,
  onDelete,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1C1D20]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-md bg-[#1C1D20] text-white h-full border-l border-[#2E3036] shadow-[var(--shadow-elevated)] flex flex-col">
        <div className="px-6 py-5 border-b border-[#2E3036] flex items-center justify-between gap-3">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6B6E75]">
              Clinical Feed
            </span>
            <h2 className="font-display text-base font-semibold text-white mt-0.5">
              Notifications
            </h2>
            <p className="font-mono text-[11px] text-[#9CA3AF] tabular-nums mt-0.5">
              {loading
                ? 'Refreshing feed...'
                : unreadCount > 0
                ? `${unreadCount} unread`
                : 'All caught up'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#2E3036] text-[11px] font-mono text-white/80 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Read all
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-2 rounded-full border border-[#2E3036] text-white/70 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#2E3036]">
          {loading ? (
            <div className="p-8 text-center font-mono text-xs text-[#6B6E75]">
              Loading notifications...
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-10 text-center">
              <Bell className="h-5 w-5 text-[#6B6E75] mx-auto mb-3" />
              <p className="text-sm font-medium text-white">No notifications</p>
              <p className="text-xs text-[#6B6E75] mt-1 leading-relaxed max-w-xs mx-auto">
                Clinical updates, blood request alerts, and donation reminders will appear here.
              </p>
            </div>
          ) : (
            notifications.map((n, index) => {
              const isUnread = !(n.read ?? n.is_read) && !n.read_at;
              const idxLabel = String(index + 1).padStart(2, '0');
              return (
                <div
                  key={n.id}
                  className="px-6 py-4 flex items-start gap-3.5 hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex flex-col items-center gap-1.5 pt-0.5 shrink-0">
                    <span className="font-mono text-[10px] text-[#6B6E75] tabular-nums">
                      {idxLabel}
                    </span>
                    <span
                      className={[
                        'h-1.5 w-1.5 rounded-full',
                        isUnread ? 'bg-[#DC2626]' : 'bg-[#2E3036]',
                      ].join(' ')}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    {n.title && (
                      <p className="text-xs font-semibold text-white">
                        {n.title}
                      </p>
                    )}
                    <p className="text-xs text-[#9CA3AF] leading-relaxed mt-0.5">
                      {n.message || n.body}
                    </p>
                    {n.created_at && (
                      <p className="font-mono text-[10px] text-[#6B6E75] mt-1.5 tabular-nums">
                        {formatClinicalDateTime(n.created_at)}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {isUnread && (
                      <button
                        type="button"
                        onClick={() => onMarkRead?.(n.id)}
                        title="Mark as read"
                        aria-label="Mark notification as read"
                        className="p-1.5 rounded text-[#9CA3AF] hover:text-[#059669] hover:bg-white/5 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDelete?.(n.id)}
                      title="Delete notification"
                      aria-label="Delete notification"
                      className="p-1.5 rounded text-[#9CA3AF] hover:text-[#DC2626] hover:bg-white/5 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

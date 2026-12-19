import { useEffect } from 'react';
import { Bell, Check, CheckCheck, Trash2, X } from 'lucide-react';
import Button from './Button';
import EmptyState from './EmptyState';

export function NotificationBell({ unreadCount = 0, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
      className="relative p-2 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
    >
      <Bell className="h-5 w-5" />
      {unreadCount > 0 && (
        <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums leading-none">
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
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-md bg-white h-full border-l border-[#E2E8F0] shadow-[var(--shadow-elevated)] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Notifications</h2>
            <p className="text-xs text-[#64748B] tabular-nums">
              {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {unreadCount > 0 && (
              <Button variant="ghost" size="xs" onClick={onMarkAllRead}>
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
          {loading ? (
            <div className="p-8 text-center text-xs text-[#64748B]">
              Loading notifications...
            </div>
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="No notifications"
              description="Clinical updates, blood request alerts, and donation reminders will appear here."
            />
          ) : (
            notifications.map((n) => {
              const isUnread = !(n.read ?? n.is_read) && !n.read_at;
              return (
                <div
                  key={n.id}
                  className={[
                    'p-4 flex items-start gap-3 transition-colors',
                    isUnread ? 'bg-[#FEF2F2]/50' : 'bg-white',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'mt-1.5 h-2 w-2 rounded-full shrink-0',
                      isUnread ? 'bg-[#DC2626]' : 'bg-slate-300',
                    ].join(' ')}
                  />
                  <div className="min-w-0 flex-1">
                    {n.title && (
                      <p className="text-xs font-semibold text-[#0F172A]">
                        {n.title}
                      </p>
                    )}
                    <p className="text-xs text-[#475569] leading-relaxed mt-0.5">
                      {n.message || n.body}
                    </p>
                    {n.created_at && (
                      <p className="text-[11px] text-[#64748B] mt-1 tabular-nums">
                        {new Date(n.created_at).toLocaleString()}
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
                        className="p-1.5 rounded-md text-[#64748B] hover:text-[#059669] hover:bg-emerald-50 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDelete?.(n.id)}
                      title="Delete notification"
                      aria-label="Delete notification"
                      className="p-1.5 rounded-md text-[#64748B] hover:text-[#E11D48] hover:bg-rose-50 cursor-pointer"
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

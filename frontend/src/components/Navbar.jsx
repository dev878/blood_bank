import { useState, useEffect, useCallback } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleLabel, getHomeRoute } from '../utils/roles';
import * as notificationAPI from '../api/notification';
import BloodBridgeMark from './BloodBridgeMark';
import Button from './ui/Button';
import NotificationDrawer, { NotificationBell } from './ui/NotificationDrawer';

const ROLE_LINKS = {
  donor: [
    { to: '/donor/hub', label: 'Donor Hub', alsoMatch: ['/donor/profile'] },
    { to: '/donor/history', label: 'History' },
    { to: '/donor/passport', label: 'QR Card' },
  ],
  blood_bank_staff: [
    { to: '/staff/dashboard', label: 'Dashboard' },
    { to: '/staff/donors', label: 'Donors' },
    { to: '/staff/inventory', label: 'Inventory' },
    { to: '/staff/wastage', label: 'Wastage' },
    { to: '/staff/requests', label: 'Requests' },
  ],
  hospital_admin: [{ to: '/hospital/dashboard', label: 'Dashboard' }],
};

export default function Navbar() {
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifLoading, setNotifLoading] = useState(false);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await notificationAPI.list();
      setNotifications(res.notifications || []);
      setUnreadCount(
        typeof res.unread_count === 'number'
          ? res.unread_count
          : (res.notifications || []).filter(
              (n) => !(n.read ?? n.is_read) && !n.read_at
            ).length
      );
    } catch {
      // Silently ignore background notification polling failures
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 45000);
    return () => clearInterval(timer);
  }, [isAuthenticated, fetchNotifications]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen]);

  const handleOpenNotifications = async () => {
    setNotifOpen(true);
    setNotifLoading(true);
    await fetchNotifications();
    setNotifLoading(false);
  };

  const handleMarkRead = async (id) => {
    try {
      await notificationAPI.markRead(id);
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === id
            ? { ...n, read: true, is_read: true, read_at: n.read_at || nowIso }
            : n
        )
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationAPI.markAllRead();
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => ({
          ...n,
          read: true,
          is_read: true,
          read_at: n.read_at || nowIso,
        }))
      );
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleDeleteNotification = async (id) => {
    try {
      const target = notifications.find((n) => n.id === id);
      await notificationAPI.remove(id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      if (target && !(target.read ?? target.is_read) && !target.read_at) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  if (!isAuthenticated) return null;

  const links = ROLE_LINKS[user?.role] || [];
  const homeRoute = getHomeRoute(user?.role);

  return (
    <>
      <header className="no-print sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E5E5E5]">
        <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Left: Brand + Desktop Nav */}
          <div className="flex items-center gap-8 min-w-0">
            <Link
              to={homeRoute}
              className="flex items-center gap-2.5 text-[#1C1D20] shrink-0"
            >
              <BloodBridgeMark className="h-6 w-6" />
              <span className="font-display text-[17px] font-semibold tracking-tight">
                BloodBridge
              </span>
            </Link>

            <nav className="hidden lg:flex items-center gap-5" aria-label="Primary">
              {links.map((link) => {
                const isCustomMatch = link.alsoMatch?.includes(location.pathname);
                return (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    className={({ isActive }) => {
                      const active = isActive || isCustomMatch;
                      return [
                        'relative py-1 text-[14px] font-medium transition-colors whitespace-nowrap',
                        active
                          ? 'text-[#1C1D20]'
                          : 'text-[#6B6E75] hover:text-[#1C1D20]',
                      ].join(' ');
                    }}
                  >
                    {({ isActive }) => {
                      const active = isActive || isCustomMatch;
                      return (
                        <>
                          <span>{link.label}</span>
                          {active && (
                            <span
                              aria-hidden="true"
                              className="absolute -bottom-1 left-1/2 -translate-x-1/2 h-1 w-1 rounded-full bg-[#DC2626]"
                            />
                          )}
                        </>
                      );
                    }}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {/* Right: Notifications, User, Logout, Mobile Menu */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <NotificationBell
              unreadCount={unreadCount}
              onClick={handleOpenNotifications}
            />

            <div className="hidden sm:flex items-center gap-3 pl-3 border-l border-[#E5E5E5]">
              <div className="text-right leading-tight">
                <div className="text-xs font-medium text-[#1C1D20] max-w-[160px] truncate">
                  {user?.full_name || user?.email}
                </div>
                <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#6B6E75]">
                  {getRoleLabel(user?.role)}
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={handleLogout}>
                <LogOut className="h-3.5 w-3.5" />
                <span>Logout</span>
              </Button>
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-[#475569] hover:text-[#1C1D20] hover:bg-[#F3F4F6] cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Charcoal Mobile slide-out drawer (< 1024px) */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 lg:hidden flex justify-end bg-[#1C1D20]/45 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="w-80 max-w-[85vw] bg-[#1C1D20] text-white h-full border-l border-[#2E3036] shadow-[var(--shadow-elevated)] flex flex-col">
            <div className="h-16 px-6 border-b border-[#2E3036] flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6B6E75]">
                  Navigation
                </span>
                <p className="font-display text-sm font-semibold text-white">
                  BloodBridge
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-full border border-[#2E3036] text-white/70 hover:text-white hover:border-white/30 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-6 py-4 border-b border-[#2E3036]">
              <p className="text-xs font-medium text-white truncate">
                {user?.full_name || user?.email}
              </p>
              <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#6B6E75] mt-0.5">
                {getRoleLabel(user?.role)}
              </p>
            </div>

            <nav
              className="flex-1 px-6 py-4 flex flex-col divide-y divide-[#2E3036] overflow-y-auto"
              aria-label="Mobile navigation links"
            >
              {links.map((link, idx) => {
                const isCustomMatch = link.alsoMatch?.includes(location.pathname);
                const indexLabel = String(idx + 1).padStart(2, '0');
                return (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    className={({ isActive }) => {
                      const active = isActive || isCustomMatch;
                      return [
                        'py-3.5 flex items-center justify-between text-base font-medium transition-colors',
                        active ? 'text-white' : 'text-[#9CA3AF] hover:text-white',
                      ].join(' ');
                    }}
                  >
                    {({ isActive }) => {
                      const active = isActive || isCustomMatch;
                      return (
                        <>
                          <span className="flex items-center gap-2.5">
                            {active && (
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 rounded-full bg-[#DC2626]"
                              />
                            )}
                            <span>{link.label}</span>
                          </span>
                          <span className="font-mono text-[11px] text-[#6B6E75]">
                            {indexLabel}
                          </span>
                        </>
                      );
                    }}
                  </NavLink>
                );
              })}
            </nav>

            <div className="p-6 border-t border-[#2E3036]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-10 rounded-lg border border-[#2E3036] text-xs font-medium text-white hover:bg-white/5 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <NotificationDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifications={notifications}
        unreadCount={unreadCount}
        loading={notifLoading}
        onMarkRead={handleMarkRead}
        onMarkAllRead={handleMarkAllRead}
        onDelete={handleDeleteNotification}
      />
    </>
  );
}

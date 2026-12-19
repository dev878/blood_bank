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
    { to: '/donor/profile', label: 'My Profile' },
    { to: '/donor/history', label: 'History' },
    { to: '/donor/passport', label: 'Health Passport' },
  ],
  blood_bank_staff: [
    { to: '/staff/dashboard', label: 'Dashboard' },
    { to: '/staff/donors', label: 'Donors' },
    { to: '/staff/inventory', label: 'Inventory' },
    { to: '/staff/wastage', label: 'Expiry & Wastage' },
    { to: '/staff/requests', label: 'Requests' },
  ],
  hospital_admin: [
    { to: '/hospital/dashboard', label: 'Dashboard' },
    { to: '/hospital/patients', label: 'Medical Portal' },
  ],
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
    if (!isAuthenticated) return;
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 45000);
    return () => clearInterval(timer);
  }, [isAuthenticated, fetchNotifications]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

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
          n.id === id ? { ...n, read: true, is_read: true, read_at: n.read_at || nowIso } : n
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
        prev.map((n) => ({ ...n, read: true, is_read: true, read_at: n.read_at || nowIso }))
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
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
        <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Left: Brand + Desktop Nav */}
          <div className="flex items-center gap-6 min-w-0">
            <Link
              to={homeRoute}
              className="flex items-center gap-2.5 text-[#0F172A] font-semibold tracking-tight shrink-0"
            >
              <BloodBridgeMark className="h-7 w-7" />
              <span className="text-base">BloodBridge</span>
            </Link>

            <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    [
                      'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap',
                      isActive
                        ? 'bg-[#FEF2F2] text-[#DC2626]'
                        : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9]',
                    ].join(' ')
                  }
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>
          </div>

          {/* Right: Notifications, User, Logout, Mobile Menu */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <NotificationBell
              unreadCount={unreadCount}
              onClick={handleOpenNotifications}
            />

            <div className="hidden sm:flex items-center gap-3 pl-2 border-l border-[#E2E8F0]">
              <div className="text-right leading-tight">
                <div className="text-xs font-semibold text-[#0F172A] max-w-[160px] truncate">
                  {user?.full_name || user?.email}
                </div>
                <div className="text-[11px] font-medium text-[#64748B]">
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
              className="md:hidden p-2 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile slide-out drawer (< 768px) */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="w-72 max-w-[85vw] bg-white h-full border-l border-[#E2E8F0] shadow-[var(--shadow-elevated)] flex flex-col">
            <div className="h-16 px-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-[#0F172A]">
                <BloodBridgeMark className="h-6 w-6" />
                <span className="text-sm">BloodBridge</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
              <p className="text-xs font-semibold text-[#0F172A] truncate">
                {user?.full_name || user?.email}
              </p>
              <p className="text-[11px] font-medium text-[#64748B] mt-0.5">
                {getRoleLabel(user?.role)}
              </p>
            </div>

            <nav className="flex-1 p-3 flex flex-col gap-1 overflow-y-auto" aria-label="Mobile navigation">
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    [
                      'px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-[#FEF2F2] text-[#DC2626]'
                        : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9]',
                    ].join(' ')
                  }
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>

            <div className="p-4 border-t border-[#E2E8F0]">
              <Button variant="secondary" fullWidth onClick={handleLogout}>
                <LogOut className="h-4 w-4" />
                Logout
              </Button>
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

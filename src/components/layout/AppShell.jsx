import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  ClipboardList,
  AlertCircle,
  MapPin,
  Settings,
  Bell,
  LogOut,
  Languages,
  ShieldCheck,
  User,
  Users,
  CalendarClock,
  FileBarChart2,
  History,
} from 'lucide-react';
import { useAuth, ROLE_HOME } from '../../context/AuthContext';
import { Drawer } from '../ui/Drawer';
import { Badge } from '../ui/Badge';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../services/apiClient';
import { offlineQueue } from '../../services/offlineQueue';

const ROLE_NAV = {
  Admin: [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/admin/zones', label: 'Resources', icon: MapPin },
    { to: '/admin/schedules', label: 'Schedules', icon: CalendarClock },
    { to: '/admin/users', label: 'Users', icon: Users },
    { to: '/admin/complaints', label: 'Complaints', icon: AlertCircle },
    { to: '/admin/reports', label: 'Reports', icon: FileBarChart2 },
    { to: '/admin/audit', label: 'Audit Trail', icon: History },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ],
  Supervisor: [
    { to: '/supervisor', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/supervisor/tasks', label: 'Tasks', icon: ClipboardList },
    { to: '/supervisor/complaints', label: 'Complaints', icon: AlertCircle },
  ],
  Contractor: [
    { to: '/contractor', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/contractor/tasks', label: 'Work Orders', icon: ClipboardList },
  ],
  Worker: [
    { to: '/worker', label: 'My Tasks', icon: ClipboardList },
    { to: '/worker/zones', label: 'Zones', icon: MapPin },
  ],
  Campus: [
    { to: '/campus', label: 'Home', icon: LayoutDashboard },
    { to: '/campus/scan', label: 'Scan QR', icon: MapPin },
    { to: '/campus/report', label: 'Report', icon: AlertCircle },
    { to: '/campus/complaints', label: 'Track', icon: ClipboardList },
  ],
};

export function AppShell({ children, title }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const [notifOpen, setNotifOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const syncNow = async () => {
    const res = await offlineQueue.syncAll(apiClient);
    const remaining = await offlineQueue.getAll();
    setPendingCount(remaining.length);
    return res;
  };

  useEffect(() => {
    const checkQueue = async () => {
      try {
        const items = await offlineQueue.getAll();
        setPendingCount(items.length);
      } catch {
        setPendingCount(0);
      }
    };
    checkQueue();
    const poll = setInterval(checkQueue, 10000);

    const handleOnline = async () => {
      setIsOnline(true);
      await syncNow();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      clearInterval(poll);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const navItems = ROLE_NAV[user?.role] || [];
  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiClient.get('/notifications').then((r) => r.data.items || []),
    refetchInterval: 10000,
  });
  const auditItems = notifData || [];

  const toggleLanguage = () => {
    const order = ['en', 'hi', 'gu'];
    const idx = order.indexOf(i18n.language);
    const next = order[(idx + 1) % order.length];
    i18n.changeLanguage(next);
    localStorage.setItem('iswachh_lang', next);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6FB] text-[#0F172A]">
      {/* Desktop Left Sidebar (sticky, internal scroll, pinned footer) */}
      <aside className="hidden md:flex md:w-64 md:flex-col sticky top-0 h-screen bg-white border-r border-slate-200 shrink-0">
        <div className="p-5 border-b border-slate-100 flex items-center gap-3 shrink-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#064E3B] via-[#059669] to-[#0D9488] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-[Poppins] font-bold text-base text-[#0F172A] truncate">i-Swachh SCET</p>
            <p className="text-xs text-slate-500 truncate">{user?.role} Portal</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === ROLE_HOME[user?.role]}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-emerald-50 text-[#059669]'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]'
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2 shrink-0 bg-white">
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <div className="w-8 h-8 rounded-full bg-emerald-50 text-[#059669] flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0F172A] truncate">{user?.name}</p>
              <p className="text-[11px] text-slate-500 truncate">{user?.role}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium text-[#E11D48] hover:bg-rose-50 transition-colors cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 md:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="md:hidden w-9 h-9 rounded-xl bg-[#047857] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-semibold text-[#0F172A] truncate">{title || 'Dashboard'}</h1>
          </div>

          <div className="flex items-center gap-2">
            {!isOnline && (
              <Badge tone="danger">Offline</Badge>
            )}
            {pendingCount > 0 && (
              <button type="button" onClick={syncNow} className="cursor-pointer">
                <Badge tone="warning">Pending sync ({pendingCount}) • Retry</Badge>
              </button>
            )}
            <button
              type="button"
              onClick={toggleLanguage}
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              aria-label="Switch language"
            >
              <Languages className="w-4 h-4 text-[#047857]" />
              <span>{i18n.language.toUpperCase()}</span>
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="relative min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#DC2626]" />
            </button>

            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="w-9 h-9 rounded-full bg-emerald-100 text-[#047857] flex items-center justify-center">
                <User className="w-4 h-4" />
              </div>
              <div className="text-left leading-tight">
                <p className="text-xs font-semibold text-[#0F172A]">{user?.name}</p>
                <p className="text-[11px] text-slate-500">{user?.role}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="md:hidden min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 hover:bg-red-50 flex items-center justify-center text-[#DC2626] cursor-pointer"
              aria-label="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 flex items-center justify-around px-2 py-1.5 shadow-[0_-4px_12px_rgba(15,23,42,0.05)]">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isScan = item.to.includes('scan');
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === ROLE_HOME[user?.role]}
              className={({ isActive }) =>
                isScan
                  ? 'flex flex-col items-center justify-center -mt-6'
                  : `flex flex-col items-center justify-center min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl text-[11px] font-medium ${
                      isActive ? 'text-[#059669] bg-emerald-50/70' : 'text-slate-500'
                    }`
              }
            >
              {isScan ? (
                <div className="w-13 h-13 rounded-full bg-gradient-to-br from-[#059669] to-[#0D9488] text-white shadow-lg flex items-center justify-center border-4 border-white">
                  <Icon className="w-6 h-6" />
                </div>
              ) : (
                <Icon className="w-5 h-5 mb-0.5" />
              )}
              <span className="truncate max-w-[72px] mt-0.5 text-[11px] font-medium">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Notifications Drawer */}
      <Drawer open={notifOpen} onClose={() => setNotifOpen(false)} title="Recent Campus Activity">
        <div className="space-y-3">
          {auditItems.map((item) => (
            <div key={item._id || item.id} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0F172A]">{item.title}</span>
                <Badge tone="emerald">{item.targetRole}</Badge>
              </div>
              <p className="text-sm text-slate-700">{item.message}</p>
            </div>
          ))}
        </div>
      </Drawer>
    </div>
  );
}

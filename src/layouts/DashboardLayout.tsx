import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  CheckCheck,
  FileCheck2,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PlusCircle,
  Repeat,
  ScrollText,
  Settings,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import type { NotificationItem } from '../types/models';
import { formatDateTime, formatINR } from '../utils/formatINR';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

export function DashboardLayout({
  title,
  breadcrumb,
  action,
  children,
}: {
  title: string;
  breadcrumb: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const { dark, toggleDark } = useTheme();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);

  const loadHeaderData = async () => {
    try {
      const [notifRes, walletRes] = await Promise.all([
        apiRequest<{ unreadCount: number; items: NotificationItem[] }>('/notifications'),
        user?.role !== 'ADMIN' ? apiRequest<{ balance: number }>('/wallet') : Promise.resolve(null),
      ]);
      setNotifications(notifRes.items);
      setUnreadCount(notifRes.unreadCount);
      if (walletRes) setWalletBalance(walletRes.balance);
    } catch {
      // Ignore background header refresh errors
    }
  };

  useEffect(() => {
    if (user) {
      loadHeaderData();
    }
  }, [user?.id]);

  const markAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  };

  const markRead = async (n: NotificationItem) => {
    if (!n.read) {
      await apiRequest(`/notifications/${n.id}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, read: true } : item)));
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setNotifOpen(false);
    if (n.link) navigate(n.link);
  };

  const navItems: NavItem[] =
    user?.role === 'ADMIN'
      ? [
          { label: 'Overview', to: '/admin', icon: LayoutDashboard, end: true },
          { label: 'Properties', to: '/admin/properties', icon: Building2 },
          { label: 'Users & Brokers', to: '/admin/users', icon: Users },
          { label: 'KYC Queue', to: '/admin/kyc', icon: UserCheck },
          { label: 'Withdrawals', to: '/admin/withdrawals', icon: Landmark },
          { label: 'Ledger & Audit', to: '/admin/audit', icon: ScrollText },
          { label: 'Settings', to: '/admin/settings', icon: Settings },
        ]
      : user?.role === 'BROKER'
      ? [
          { label: 'Overview', to: '/broker', icon: LayoutDashboard, end: true },
          { label: 'My Properties', to: '/broker/properties', icon: Building2, end: true },
          { label: 'New Listing', to: '/broker/properties/new', icon: PlusCircle },
          { label: 'Enquiries', to: '/broker/enquiries', icon: MessageSquare },
          { label: 'Earnings Wallet', to: '/broker/wallet', icon: Wallet },
        ]
      : [
          { label: 'Overview', to: '/investor', icon: LayoutDashboard, end: true },
          { label: 'Marketplace', to: '/properties', icon: Building2 },
          { label: 'Portfolio', to: '/investor/portfolio', icon: FileCheck2 },
          { label: 'Secondary Market', to: '/secondary', icon: Repeat },
          { label: 'Wallet & Ledger', to: '/investor/wallet', icon: Wallet },
          { label: 'KYC Verification', to: '/investor/kyc', icon: ShieldCheck },
          { label: 'Enquiries', to: '/investor/enquiries', icon: MessageSquare },
        ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] dark:bg-[#090E17] text-[#111827] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0F2A4A] text-white">
        <div className="flex h-16 items-center justify-between px-6 border-b border-white/10">
          <Link to="/" className="font-display text-lg font-bold tracking-tight text-white">
            PropSlice
          </Link>
          <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-medium text-slate-200">
            {user?.role}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-white/15 text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4 space-y-2">
          <NavLink
            to="/profile"
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span className="truncate">{user?.name}</span>
          </NavLink>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-[#0F2A4A] text-white flex flex-col">
            <div className="flex h-16 items-center justify-between px-5 border-b border-white/10">
              <Link to="/" className="font-display text-lg font-bold text-white">
                PropSlice
              </Link>
              <button onClick={() => setMobileOpen(false)} aria-label="Close navigation">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="border-t border-white/10 p-4 space-y-2">
              <Link
                to="/profile"
                onClick={() => setMobileOpen(false)}
                className="block rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-white/10"
              >
                Profile & Security
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full text-left rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-white/10"
              >
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm text-slate-500 dark:text-slate-400 truncate">{breadcrumb}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {walletBalance !== null && (
              <Link
                to={user?.role === 'BROKER' ? '/broker/wallet' : '/investor/wallet'}
                className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-300 whitespace-nowrap"
              >
                <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="font-mono tabular-nums">{formatINR(walletBalance)}</span>
              </Link>
            )}

            <button
              type="button"
              onClick={toggleDark}
              className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Toggle color theme"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  loadHeaderData();
                }}
                className="relative rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded bg-red-600 px-1 text-[10px] font-semibold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl z-50 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-sm font-semibold">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0F2A4A] dark:text-emerald-400 hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500">No notifications yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => markRead(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
                            !n.read ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {n.title}
                            </span>
                            {!n.read && <span className="text-[10px] font-medium text-blue-600">New</span>}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                            {n.body}
                          </p>
                          <span className="mt-1 block text-[11px] text-slate-400">
                            {formatDateTime(n.createdAt)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-8 py-6">
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {title}
            </h1>
            {action && <div className="shrink-0">{action}</div>}
          </div>
          {children}
        </main>

        <footer className="border-t border-slate-200 dark:border-slate-800 px-8 py-4 text-xs text-slate-500 dark:text-slate-400">
          This is an academic project. No real money or securities are involved.
        </footer>
      </div>
    </div>
  );
}

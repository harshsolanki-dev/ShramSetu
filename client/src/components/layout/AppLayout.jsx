import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  HardHat,
  LayoutDashboard,
  Users,
  FolderKanban,
  MapPin,
  CalendarCheck2,
  ClipboardList,
  Boxes,
  TrendingUp,
  ShieldCheck,
  FileBarChart2,
  Sparkles,
  AlertOctagon,
  Banknote,
  Wallet,
  UserCircle2,
  Activity,
  LogOut,
  Building2,
  Menu,
  X,
  Download,
} from 'lucide-react';
import { getDashboardPath, ROLE_LABELS, useAuth } from '@/context/AuthContext';
import NotificationBell from '@/components/layout/NotificationBell';

export default function AppLayout({ children }) {
  const { user, company, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const onInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    try {
      const choice = await installPrompt.userChoice;
      if (choice?.outcome === 'accepted') setInstallPrompt(null);
    } catch {
      setInstallPrompt(null);
    }
  };

  const handleLogout = async () => {
    setSidebarOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const navItems = (() => {
    const items = [
      { to: getDashboardPath(user?.role), label: 'Dashboard', icon: LayoutDashboard, end: true },
    ];
    if (user?.role === 'company_admin') {
      items.push(
        { to: '/admin/projects', label: 'Projects', icon: FolderKanban },
        { to: '/admin/workers', label: 'Workers', icon: HardHat },
        { to: '/admin/tasks', label: 'Tasks', icon: ClipboardList },
        { to: '/admin/attendance', label: 'Attendance', icon: CalendarCheck2 },
        { to: '/admin/inventory', label: 'Inventory', icon: Boxes },
        { to: '/admin/progress', label: 'Progress', icon: TrendingUp },
        { to: '/admin/safety', label: 'Safety', icon: ShieldCheck },
        { to: '/admin/problems', label: 'Problems', icon: AlertOctagon },
        { to: '/admin/reports', label: 'Reports', icon: FileBarChart2 },
        { to: '/admin/ai', label: 'AI Assistant', icon: Sparkles },
        { to: '/admin/payroll', label: 'Payroll', icon: Banknote, end: true },
        { to: '/admin/payroll/advances', label: 'Advance Mgmt', icon: Wallet },
        { to: '/admin/users', label: 'Users', icon: Users }
      );
    } else if (user?.role === 'site_manager') {
      items.push(
        { to: '/manager/sites', label: 'My Sites', icon: MapPin },
        { to: '/manager/workers', label: 'My Workers', icon: HardHat },
        { to: '/manager/tasks', label: 'Tasks', icon: ClipboardList },
        { to: '/manager/attendance', label: 'Attendance', icon: CalendarCheck2 },
        { to: '/manager/inventory', label: 'Inventory', icon: Boxes },
        { to: '/manager/progress', label: 'Progress', icon: TrendingUp },
        { to: '/manager/safety', label: 'Safety', icon: ShieldCheck },
        { to: '/manager/problems', label: 'Problems', icon: AlertOctagon },
        { to: '/manager/reports', label: 'Reports', icon: FileBarChart2 }
      );
    } else if (user?.role === 'worker') {
      items.push(
        { to: '/worker/attendance', label: 'Attendance', icon: CalendarCheck2 },
        { to: '/worker/tasks', label: 'My Tasks', icon: ClipboardList },
        { to: '/worker/problems', label: 'Report Problem', icon: AlertOctagon },
        { to: '/worker/advances', label: 'Salary & Advance', icon: Wallet },
        { to: '/worker/slips', label: 'Salary Slips', icon: Banknote },
        { to: '/worker/profile', label: 'My Profile', icon: UserCircle2 }
      );
    }
    items.push({ to: '/health', label: 'Health', icon: Activity });
    return items;
  })();

  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
      isActive
        ? 'bg-amber-100 text-amber-900'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
        <Link
          to={getDashboardPath(user?.role)}
          onClick={() => setSidebarOpen(false)}
          className="flex items-center gap-2.5 min-w-0"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-600 text-white">
            <HardHat className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight text-slate-900">
              ShramSetu
            </p>
            {company && (
              <p className="flex items-center gap-1 truncate text-xs text-slate-500">
                <Building2 className="h-3 w-3 shrink-0" />
                <span className="truncate">{company.name}</span>
              </p>
            )}
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={linkClass}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <div className="mb-3">
          <p className="truncate text-sm font-semibold text-slate-900">
            {user?.name}
          </p>
          <p className="text-xs font-medium text-amber-700">
            {ROLE_LABELS[user?.role] || user?.role}
          </p>
          {company && (
            <p className="mt-0.5 text-[11px] text-slate-400">
              Code: {company.code}
            </p>
          )}
        </div>
        {installPrompt && (
          <button
            type="button"
            onClick={handleInstallApp}
            className="mb-2 flex w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-amber-700"
          >
            <Download className="h-4 w-4" />
            Install App
          </button>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Mobile / tablet top header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link
            to={getDashboardPath(user?.role)}
            className="flex items-center gap-2"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-600 text-white">
              <HardHat className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold text-slate-900">ShramSetu</span>
          </Link>
        </div>
        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
          {ROLE_LABELS[user?.role] || user?.role}
        </span>
      </header>

      {/* Mobile slide-over drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-64 bg-white shadow-xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop fixed sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r border-slate-200 bg-white lg:block">
        {SidebarContent}
      </aside>

      {/* Main content */}
      <div className="lg:pl-64">
        <div className="sticky top-0 z-20 flex items-center justify-end gap-3 border-b border-slate-200/80 bg-white/90 px-4 py-2.5 backdrop-blur sm:px-6 lg:px-8">
          <span className="hidden text-xs text-slate-500 sm:inline">
            {company?.name} · <strong>{user?.name}</strong>
          </span>
          <NotificationBell align="right" />
        </div>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  HardHat,
  LayoutDashboard,
  Users,
  FolderKanban,
  MapPin,
  CalendarCheck2,
  CalendarOff,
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
  Search,
} from 'lucide-react';
import { getDashboardPath, ROLE_LABELS, useAuth } from '@/context/AuthContext';
import NotificationBell from '@/components/layout/NotificationBell';

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AppLayout({ children }) {
  const { user, company, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef(null);
  const searchInputRef = useRef(null);

  const isWorker = user?.role === 'worker';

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

  // Keyboard shortcut: "/" focuses page search, Escape closes dropdown
  useEffect(() => {
    const onKeyDown = (e) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        searchInputRef.current?.blur();
      }
    };
    const onClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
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

  const navGroups = useMemo(() => {
    const dashTo = getDashboardPath(user?.role);
    if (user?.role === 'company_admin') {
      return [
        {
          label: 'Overview',
          items: [
            { to: dashTo, label: 'Dashboard', icon: LayoutDashboard, end: true, keywords: 'home kpi overview' },
            { to: '/admin/reports', label: 'Reports', icon: FileBarChart2, keywords: 'export csv pdf analytics' },
            { to: '/admin/ai', label: 'AI Assistant', icon: Sparkles, keywords: 'chat gemini insights' },
          ],
        },
        {
          label: 'Field Operations',
          items: [
            { to: '/admin/projects', label: 'Projects & Sites', icon: FolderKanban, keywords: 'sites map location' },
            { to: '/admin/workers', label: 'Workers', icon: HardHat, keywords: 'labour staff wages' },
            { to: '/admin/tasks', label: 'Tasks', icon: ClipboardList, keywords: 'work orders assignments' },
            { to: '/admin/attendance', label: 'Attendance', icon: CalendarCheck2, keywords: 'qr gps check-in' },
            { to: '/admin/leaves', label: 'Leave Requests', icon: CalendarOff, keywords: 'leave time off sick' },
            { to: '/admin/progress', label: 'Progress', icon: TrendingUp, keywords: 'milestones schedule' },
            { to: '/admin/safety', label: 'Safety', icon: ShieldCheck, keywords: 'incidents checklist ppe' },
            { to: '/admin/problems', label: 'Site Problems', icon: AlertOctagon, keywords: 'issues defects repair' },
          ],
        },
        {
          label: 'Materials',
          items: [
            { to: '/admin/inventory', label: 'Inventory', icon: Boxes, keywords: 'stock cement steel transfer' },
          ],
        },
        {
          label: 'Finance & Payroll',
          items: [
            { to: '/admin/payroll', label: 'Payroll', icon: Banknote, end: true, keywords: 'salary payslip payments' },
            { to: '/admin/payroll/advances', label: 'Advance Mgmt', icon: Wallet, keywords: 'advances loans requests' },
          ],
        },
        {
          label: 'Administration',
          items: [
            { to: '/admin/users', label: 'Users & Roles', icon: Users, keywords: 'accounts managers passwords' },
            { to: '/health', label: 'System Health', icon: Activity, keywords: 'status database api' },
          ],
        },
      ];
    }

    if (user?.role === 'site_manager') {
      return [
        {
          label: 'Overview',
          items: [
            { to: dashTo, label: 'Dashboard', icon: LayoutDashboard, end: true, keywords: 'home overview' },
            { to: '/manager/reports', label: 'Reports', icon: FileBarChart2, keywords: 'export csv pdf' },
            { to: '/manager/ai', label: 'AI Assistant', icon: Sparkles, keywords: 'chat gemini insights' },
          ],
        },
        {
          label: 'Field Operations',
          items: [
            { to: '/manager/sites', label: 'My Sites', icon: MapPin, keywords: 'locations radius' },
            { to: '/manager/workers', label: 'My Workers', icon: HardHat, keywords: 'crew labour' },
            { to: '/manager/tasks', label: 'Tasks', icon: ClipboardList, keywords: 'work assignments' },
            { to: '/manager/attendance', label: 'Attendance', icon: CalendarCheck2, keywords: 'qr gps daily' },
            { to: '/manager/leaves', label: 'Leave Requests', icon: CalendarOff, keywords: 'leave time off sick' },
            { to: '/manager/progress', label: 'Progress', icon: TrendingUp, keywords: 'milestones' },
            { to: '/manager/safety', label: 'Safety', icon: ShieldCheck, keywords: 'checklist incidents' },
            { to: '/manager/problems', label: 'Site Problems', icon: AlertOctagon, keywords: 'issues defects' },
          ],
        },
        {
          label: 'Materials & System',
          items: [
            { to: '/manager/inventory', label: 'Inventory', icon: Boxes, keywords: 'stock usage' },
            { to: '/health', label: 'System Health', icon: Activity, keywords: 'status' },
          ],
        },
      ];
    }

    return [
      {
        label: 'Field Work',
        items: [
          { to: dashTo, label: 'Dashboard', icon: LayoutDashboard, end: true, keywords: 'home' },
          { to: '/worker/attendance', label: 'Attendance', icon: CalendarCheck2, keywords: 'qr scan gps' },
          { to: '/worker/leaves', label: 'Leave', icon: CalendarOff, keywords: 'leave request sick' },
          { to: '/worker/tasks', label: 'My Tasks', icon: ClipboardList, keywords: 'work' },
          { to: '/worker/problems', label: 'Report Problem', icon: AlertOctagon, keywords: 'issue photo' },
        ],
      },
      {
        label: 'Compensation',
        items: [
          { to: '/worker/advances', label: 'Salary & Advance', icon: Wallet, keywords: 'request money' },
          { to: '/worker/slips', label: 'Salary Slips', icon: Banknote, keywords: 'payslip pdf' },
        ],
      },
      {
        label: 'Account',
        items: [
          { to: '/worker/profile', label: 'My Profile', icon: UserCircle2, keywords: 'details' },
          { to: '/health', label: 'System Health', icon: Activity, keywords: 'status' },
        ],
      },
    ];
  }, [user?.role]);

  const allNavItems = useMemo(
    () => navGroups.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label }))),
    [navGroups]
  );

  const filteredSearchItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allNavItems.slice(0, 6);
    return allNavItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.keywords && item.keywords.toLowerCase().includes(q))
    );
  }, [allNavItems, searchQuery]);

  const handleSelectSearch = (to) => {
    setSearchQuery('');
    setSearchOpen(false);
    navigate(to);
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter' && filteredSearchItems.length > 0) {
      e.preventDefault();
      handleSelectSearch(filteredSearchItems[0].to);
    }
  };

  const linkClass = ({ isActive }) =>
    `group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition duration-150 ${
      isActive
        ? 'bg-slate-800/95 text-white'
        : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
    }`;

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#0F172A] text-slate-200">
      {/* Brand header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-800 px-4">
        <Link
          to={getDashboardPath(user?.role)}
          onClick={() => setSidebarOpen(false)}
          className="flex min-w-0 items-center gap-2.5"
        >
          <img
            src="/shramsetu-icon.png"
            alt="ShramSetu"
            className="h-9 w-9 shrink-0 rounded-lg object-contain"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-white">
              ShramSetu
            </p>
            {company && (
              <p className="flex items-center gap-1 truncate text-[11px] text-slate-400">
                <Building2 className="h-3 w-3 shrink-0" />
                <span className="truncate">{company.name}</span>
              </p>
            )}
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setSidebarOpen(false)}
                    className={linkClass}
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#EA580C]" />
                        )}
                        <Icon
                          className={`h-4 w-4 shrink-0 transition ${
                            isActive
                              ? 'text-[#EA580C]'
                              : 'text-slate-400 group-hover:text-slate-200'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer: Install PWA + Account + Logout */}
      <div className="shrink-0 border-t border-slate-800 p-3.5">
        {installPrompt && (
          <button
            type="button"
            onClick={handleInstallApp}
            className="mb-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#EA580C] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#C2410C]"
          >
            <Download className="h-3.5 w-3.5" />
            Install App
          </button>
        )}
        <div className="mb-3 flex items-center gap-2.5 px-1">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-xs font-bold text-slate-200 ring-1 ring-slate-700">
            {getInitials(user?.name)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">
              {user?.name}
            </p>
            <p className="truncate text-[11px] text-slate-400">
              {ROLE_LABELS[user?.role] || user?.role}
              {company?.code ? ` · ${company.code}` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  const workerBottomNav = [
    { to: '/worker', label: 'Home', icon: LayoutDashboard, end: true },
    { to: '/worker/attendance', label: 'Attend', icon: CalendarCheck2 },
    { to: '/worker/tasks', label: 'Tasks', icon: ClipboardList },
    { to: '/worker/problems', label: 'Report', icon: AlertOctagon },
    { to: '/worker/advances', label: 'Pay', icon: Wallet },
  ];

  return (
    <div className="min-h-screen bg-[#F4F6F9]">
      {/* Mobile slide-over drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-64 shadow-2xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop fixed dark sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-800 lg:block">
        {SidebarContent}
      </aside>

      {/* Main area */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Unified Top Bar: Mobile Menu + Page Search + Notifications + Profile */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200/90 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 transition hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link
              to={getDashboardPath(user?.role)}
              className="flex items-center gap-2 lg:hidden"
            >
              <img
                src="/shramsetu-icon.png"
                alt="ShramSetu"
                className="h-8 w-8 shrink-0 rounded-lg object-contain"
              />
              <span className="text-sm font-bold tracking-tight text-slate-900">
                ShramSetu
              </span>
            </Link>

            {/* Quick Page Search */}
            <div ref={searchRef} className="relative hidden w-full max-w-sm sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Jump to page... (press /)"
                aria-label="Search pages"
                className="w-full rounded-lg border border-slate-300/90 bg-slate-50/70 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-[#EA580C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/15"
              />
              {searchOpen && (
                <div className="absolute left-0 right-0 top-full z-40 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                  {filteredSearchItems.length === 0 ? (
                    <p className="px-3.5 py-3 text-xs text-slate-500">
                      No matching pages found.
                    </p>
                  ) : (
                    filteredSearchItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.to}
                          type="button"
                          onClick={() => handleSelectSearch(item.to)}
                          className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
                        >
                          <span className="flex items-center gap-2.5 font-medium">
                            <Icon className="h-4 w-4 text-slate-400" />
                            {item.label}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {item.group}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right cluster: Notifications + Profile */}
          <div className="flex shrink-0 items-center gap-2.5">
            <NotificationBell align="right" />
            <div className="hidden h-6 w-px bg-slate-200 sm:block" />
            <div className="hidden items-center gap-2.5 sm:flex">
              <div className="text-right leading-tight">
                <p className="text-xs font-semibold text-slate-900">
                  {user?.name}
                </p>
                <p className="text-[11px] text-slate-500">
                  {ROLE_LABELS[user?.role] || user?.role}
                </p>
              </div>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F172A] text-xs font-bold text-white">
                {getInitials(user?.name)}
              </div>
            </div>
          </div>
        </header>

        {/* Page body */}
        <main
          className={`mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 ${
            isWorker ? 'pb-24 lg:pb-8' : ''
          }`}
        >
          {children}
        </main>
      </div>

      {/* High-contrast Mobile Bottom Navigation for Workers */}
      {isWorker && (
        <nav
          aria-label="Worker quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-300 bg-white shadow-[0_-2px_10px_rgba(15,23,42,0.06)] lg:hidden"
        >
          <div className="grid grid-cols-5">
            {workerBottomNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition ${
                      isActive
                        ? 'text-[#EA580C]'
                        : 'text-slate-700 hover:text-slate-950'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`flex h-7 w-11 items-center justify-center rounded-full ${
                          isActive ? 'bg-orange-100 text-[#EA580C]' : ''
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}

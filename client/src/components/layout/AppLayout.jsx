import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  HardHat,
  LayoutDashboard,
  Users,
  FolderKanban,
  MapPin,
  Activity,
  LogOut,
  Building2,
} from 'lucide-react';
import { getDashboardPath, ROLE_LABELS, useAuth } from '@/context/AuthContext';

export default function AppLayout({ children }) {
  const { user, company, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const navLinkClass = ({ isActive }) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      isActive
        ? 'bg-amber-100 text-amber-800'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-6">
            <Link
              to={getDashboardPath(user?.role)}
              className="flex items-center gap-2.5"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-600 text-white">
                <HardHat className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold leading-tight text-slate-900">
                  ShramSetu
                </p>
                {company && (
                  <p className="flex items-center gap-1 text-xs text-slate-500">
                    <Building2 className="h-3 w-3" />
                    {company.name} ({company.code})
                  </p>
                )}
              </div>
            </Link>

            <nav className="flex flex-wrap items-center gap-1">
              <NavLink to={getDashboardPath(user?.role)} end className={navLinkClass}>
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </NavLink>
              {user?.role === 'company_admin' && (
                <>
                  <NavLink to="/admin/projects" className={navLinkClass}>
                    <FolderKanban className="h-4 w-4" />
                    Projects
                  </NavLink>
                  <NavLink to="/admin/users" className={navLinkClass}>
                    <Users className="h-4 w-4" />
                    Users
                  </NavLink>
                </>
              )}
              {user?.role === 'site_manager' && (
                <NavLink to="/manager/sites" className={navLinkClass}>
                  <MapPin className="h-4 w-4" />
                  My Sites
                </NavLink>
              )}
              <NavLink to="/health" className={navLinkClass}>
                <Activity className="h-4 w-4" />
                Health
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight text-slate-900">
                {user?.name}
              </p>
              <p className="text-xs text-amber-700 font-medium">
                {ROLE_LABELS[user?.role] || user?.role}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}

import { Link } from 'react-router-dom';
import { HardHat, ShieldCheck, Users, FolderKanban, CalendarCheck2, Banknote, ArrowRight, Layers } from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { useAuth } from '@/context/AuthContext';

export default function AdminDashboard() {
  const { user, company } = useAuth();

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Company Admin Dashboard
              </span>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
                Welcome, {user?.name}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                You manage <strong>{company?.name}</strong> (Company Code:{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">
                  {company?.code}
                </code>
                ).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/admin/workers"
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-amber-700"
              >
                <HardHat className="h-4 w-4" />
                Workers
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/admin/projects"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <FolderKanban className="h-4 w-4" />
                Projects &amp; Sites
              </Link>
              <Link
                to="/admin/attendance"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <CalendarCheck2 className="h-4 w-4" />
                Attendance
              </Link>
              <Link
                to="/admin/payroll"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <Banknote className="h-4 w-4" />
                Payroll
              </Link>
              <Link
                to="/admin/users"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <Users className="h-4 w-4" />
                Manage Users
              </Link>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FolderKanban className="h-4 w-4 text-amber-600" />
              Projects &amp; Sites
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Create construction projects, map site coordinates with attendance radius, and assign Site Managers.
            </p>
            <Link
              to="/admin/projects"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800"
            >
              Open projects <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Users className="h-4 w-4 text-amber-600" />
              Accounts &amp; Access
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Create Site Manager and Worker logins, reset passwords, or deactivate accounts.
            </p>
            <Link
              to="/admin/users"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800"
            >
              Open user management <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <HardHat className="h-4 w-4 text-amber-600" />
              Workers &amp; Wages
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Manage daily &amp; monthly workers, wage history, assigned sites, and optional login links.
            </p>
            <Link
              to="/admin/workers"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800"
            >
              Open workers <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Layers className="h-4 w-4 text-amber-600" />
              Upcoming Modules
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Tasks, QR+GPS Attendance, Payroll, Advances, Inventory, Milestones, Safety, AI &amp; Reports come next.
            </p>
            <p className="mt-3 text-xs text-slate-400">
              Workspace: {company?.settings?.currency || 'INR'} · {company?.settings?.timezone || 'Asia/Kolkata'}
            </p>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

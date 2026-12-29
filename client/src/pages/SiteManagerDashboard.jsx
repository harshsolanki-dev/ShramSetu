import { Link } from 'react-router-dom';
import { ClipboardList, HardHat, Shield, MapPin, CalendarCheck2, ArrowRight } from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { useAuth } from '@/context/AuthContext';

export default function SiteManagerDashboard() {
  const { user, company } = useAuth();

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800">
                <HardHat className="h-3.5 w-3.5" />
                Site Manager Dashboard
              </span>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
                Welcome, {user?.name}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Signed in under <strong>{company?.name}</strong> ({user?.email}).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/manager/sites"
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-amber-700"
              >
                <MapPin className="h-4 w-4" />
                My Sites
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/manager/workers"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <HardHat className="h-4 w-4" />
                My Workers
              </Link>
              <Link
                to="/manager/attendance"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <CalendarCheck2 className="h-4 w-4" />
                Attendance
              </Link>
            </div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Shield className="h-4 w-4 text-amber-600" />
              Your Access Scope
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Site Managers can only access assigned sites and operational features. Admin-only pages (like User Management and Company Payroll approvals) are blocked on the server.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ClipboardList className="h-4 w-4 text-amber-600" />
              Coming Next
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Assigned sites, tasks, QR + GPS attendance monitoring, material logs, milestones, and safety reporting will appear here as later modules are built.
            </p>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

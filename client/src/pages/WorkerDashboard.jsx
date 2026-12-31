import { Link } from 'react-router-dom';
import {
  User,
  CalendarCheck2,
  CalendarOff,
  ClipboardList,
  AlertOctagon,
  Banknote,
  Wallet,
  Shield,
  ArrowRight,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { useAuth } from '@/context/AuthContext';

export default function WorkerDashboard() {
  const { user, company } = useAuth();

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                <User className="h-3.5 w-3.5" />
                Worker Dashboard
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
                to="/worker/attendance"
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-amber-700"
              >
                <CalendarCheck2 className="h-4 w-4" />
                Scan Attendance
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/worker/leaves"
                className="inline-flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-medium text-sky-800 transition hover:bg-sky-100"
              >
                <CalendarOff className="h-4 w-4" />
                Leave
              </Link>
              <Link
                to="/worker/tasks"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <ClipboardList className="h-4 w-4" />
                My Tasks
              </Link>
              <Link
                to="/worker/problems"
                className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-800 transition hover:bg-rose-100"
              >
                <AlertOctagon className="h-4 w-4" />
                Report Problem
              </Link>
              <Link
                to="/worker/advances"
                className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 transition hover:bg-amber-100"
              >
                <Wallet className="h-4 w-4" />
                Salary &amp; Advance
              </Link>
              <Link
                to="/worker/slips"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <Banknote className="h-4 w-4" />
                Salary Slips
              </Link>
              <Link
                to="/worker/profile"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <User className="h-4 w-4" />
                My Profile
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
              Workers can only access their own records. Admin and Site Manager pages and APIs are blocked by the server.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CalendarCheck2 className="h-4 w-4 text-amber-600" />
              Daily Site Tools
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Use the menu or quick links above to scan QR + GPS attendance, update your assigned tasks, report site problems with photos, request salary advances, and download approved payslips.
            </p>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

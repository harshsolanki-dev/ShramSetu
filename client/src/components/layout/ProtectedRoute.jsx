import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert, Loader2 } from 'lucide-react';
import { getDashboardPath, ROLE_LABELS, useAuth } from '@/context/AuthContext';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
          Checking your session...
        </div>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Access Denied (403)
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Your role (<strong>{ROLE_LABELS[user.role] || user.role}</strong>) does not have permission to view this page.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Required role: {allowedRoles.map((r) => ROLE_LABELS[r] || r).join(' or ')}
          </p>
          <Link
            to={getDashboardPath(user.role)}
            className="mt-6 inline-flex items-center justify-center rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-amber-700"
          >
            Go to my dashboard
          </Link>
        </div>
      </main>
    );
  }

  return children;
}

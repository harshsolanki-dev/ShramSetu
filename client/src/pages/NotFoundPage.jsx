import { Link } from 'react-router-dom';
import { HardHat } from 'lucide-react';
import { getDashboardPath, useAuth } from '@/context/AuthContext';

export default function NotFoundPage() {
  const { user } = useAuth();

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
          <HardHat className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          The page you are looking for does not exist.
        </p>
        <Link
          to={user ? getDashboardPath(user.role) : '/login'}
          className="mt-6 inline-flex items-center justify-center rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-amber-700"
        >
          {user ? 'Go to dashboard' : 'Go to login'}
        </Link>
      </div>
    </main>
  );
}

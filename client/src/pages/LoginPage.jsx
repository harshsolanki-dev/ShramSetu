import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { HardHat, Loader2, LogIn, Activity } from 'lucide-react';
import { getDashboardPath, useAuth } from '@/context/AuthContext';

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companyCode, setCompanyCode] = useState('');
  const [showCompanyCode, setShowCompanyCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!loading && user) {
    return <Navigate to={getDashboardPath(user.role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const payload = {
        email: email.trim(),
        password,
        ...(companyCode.trim() ? { companyCode: companyCode.trim() } : {}),
      };
      const data = await login(payload);
      navigate(getDashboardPath(data.user.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please try again.');
      if (err.status === 409) {
        setShowCompanyCode(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-amber-600 text-white">
              <HardHat className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Sign in to ShramSetu
              </h1>
              <p className="text-sm text-slate-500">
                Workforce &amp; site management portal
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-sm font-medium text-slate-700"
              >
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-slate-700"
              >
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            {showCompanyCode ? (
              <div>
                <label
                  htmlFor="login-company-code"
                  className="block text-sm font-medium text-slate-700"
                >
                  Company Code{' '}
                  <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="login-company-code"
                  type="text"
                  value={companyCode}
                  onChange={(e) => setCompanyCode(e.target.value.toUpperCase())}
                  placeholder="e.g. SHRM-A1B2"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowCompanyCode(true)}
                className="text-xs font-medium text-amber-700 hover:text-amber-800"
              >
                + Use a Company Code (if email belongs to multiple companies)
              </button>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            New construction company?{' '}
            <Link
              to="/register"
              className="font-semibold text-amber-700 hover:text-amber-800"
            >
              Register company
            </Link>
          </p>
        </div>

        <div className="mt-4 text-center">
          <Link
            to="/health"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-amber-700"
          >
            <Activity className="h-3.5 w-3.5" />
            System health check
          </Link>
        </div>
      </div>
    </main>
  );
}

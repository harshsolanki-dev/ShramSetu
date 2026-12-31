import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Loader2, LogIn, Activity, Eye, EyeOff } from 'lucide-react';
import { getDashboardPath, useAuth } from '@/context/AuthContext';
import AuthBrandPanel from '@/components/layout/AuthBrandPanel';

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    <main className="flex min-h-screen bg-[#F4F6F9]">
      <AuthBrandPanel />

      <section className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          {/* Mobile Brand Header */}
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <img
              src="/shramsetu-icon.png"
              alt="ShramSetu"
              className="h-10 w-10 shrink-0 rounded-lg object-contain"
            />
            <div>
              <p className="text-base font-bold tracking-tight text-slate-900">
                ShramSetu
              </p>
              <p className="text-xs text-slate-500">
                Workforce &amp; site management portal
              </p>
            </div>
          </div>

          <div className="ss-surface p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <img
                src="/shramsetu-icon.png"
                alt="ShramSetu"
                className="hidden h-10 w-10 shrink-0 rounded-lg object-contain lg:block"
              />
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  Sign in to ShramSetu
                </h1>
                <p className="mt-0.5 text-sm text-slate-600">
                  Enter your company credentials to continue.
                </p>
              </div>
            </div>

            {error && (
              <div className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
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
                  className="ss-input mt-1.5"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="ss-input pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition hover:text-slate-700"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {showCompanyCode ? (
                <div>
                  <label
                    htmlFor="login-company-code"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Company Code{' '}
                    <span className="font-normal normal-case text-slate-400">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="login-company-code"
                    type="text"
                    value={companyCode}
                    onChange={(e) => setCompanyCode(e.target.value.toUpperCase())}
                    placeholder="e.g. SHRM-A1B2"
                    className="ss-input mt-1.5 uppercase"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowCompanyCode(true)}
                  className="text-xs font-medium text-slate-600 underline decoration-slate-300 underline-offset-4 transition hover:text-[#EA580C] hover:decoration-orange-400"
                >
                  Use a Company Code (if email belongs to multiple companies)
                </button>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="ss-btn-primary mt-2 w-full py-2.5"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                {submitting ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <div className="mt-6 border-t border-slate-200 pt-5 text-center text-sm text-slate-600">
              New construction company?{' '}
              <Link
                to="/register"
                className="font-semibold text-[#EA580C] transition hover:text-[#C2410C]"
              >
                Register company
              </Link>
            </div>
          </div>

          <div className="mt-5 text-center">
            <Link
              to="/health"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-900"
            >
              <Activity className="h-3.5 w-3.5" />
              System health status
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

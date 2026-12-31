import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Loader2, Building2, Activity, Info } from 'lucide-react';
import { getDashboardPath, useAuth } from '@/context/AuthContext';
import AuthBrandPanel from '@/components/layout/AuthBrandPanel';

export default function RegisterPage() {
  const { user, loading, register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    companyName: '',
    companyCode: '',
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!loading && user) {
    return <Navigate to={getDashboardPath(user.role)} replace />;
  }

  const updateField = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        companyName: form.companyName.trim(),
        ...(form.companyCode.trim()
          ? { companyCode: form.companyCode.trim().toUpperCase() }
          : {}),
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
      };
      const data = await register(payload);
      navigate(getDashboardPath(data.user.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Registration failed. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen bg-[#F4F6F9]">
      <AuthBrandPanel />

      <section className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-lg">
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
                Create a new company workspace
              </p>
            </div>
          </div>

          <div className="ss-surface p-6 sm:p-8">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Register your company
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Creates an isolated company workspace and Company Admin account.
              </p>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              <span>
                Site Managers and Workers cannot self-register. Add them from{' '}
                <strong>Users &amp; Roles</strong> after creating your workspace.
              </span>
            </div>

            {error && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="reg-company-name"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Company name
                  </label>
                  <input
                    id="reg-company-name"
                    type="text"
                    required
                    value={form.companyName}
                    onChange={updateField('companyName')}
                    placeholder="e.g. BuildTech Constructions"
                    className="ss-input mt-1.5"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-company-code"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Company code{' '}
                    <span className="font-normal normal-case text-slate-400">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="reg-company-code"
                    type="text"
                    value={form.companyCode}
                    onChange={updateField('companyCode')}
                    placeholder="Auto-generated if blank"
                    className="ss-input mt-1.5 uppercase placeholder:normal-case"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-phone"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Phone{' '}
                    <span className="font-normal normal-case text-slate-400">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    value={form.phone}
                    onChange={updateField('phone')}
                    placeholder="+91 98765 43210"
                    className="ss-input mt-1.5"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-name"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Admin full name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={updateField('name')}
                  placeholder="Your full name"
                  className="ss-input mt-1.5"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Admin email address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={form.email}
                  onChange={updateField('email')}
                  placeholder="admin@company.com"
                  className="ss-input mt-1.5"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Password
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={updateField('password')}
                    placeholder="Min 8 chars, letters + numbers"
                    className="ss-input mt-1.5"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-confirm-password"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Confirm password
                  </label>
                  <input
                    id="reg-confirm-password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={form.confirmPassword}
                    onChange={updateField('confirmPassword')}
                    placeholder="Re-enter password"
                    className="ss-input mt-1.5"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="ss-btn-primary mt-2 w-full py-2.5"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Building2 className="h-4 w-4" />
                )}
                {submitting
                  ? 'Creating workspace...'
                  : 'Create company & admin account'}
              </button>
            </form>

            <div className="mt-6 border-t border-slate-200 pt-5 text-center text-sm text-slate-600">
              Already have an account?{' '}
              <Link
                to="/login"
                className="font-semibold text-[#EA580C] transition hover:text-[#C2410C]"
              >
                Sign in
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

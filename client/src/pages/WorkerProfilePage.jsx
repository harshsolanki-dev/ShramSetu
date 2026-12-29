import { useCallback, useEffect, useState } from 'react';
import {
  User,
  Phone,
  MapPin,
  Calendar,
  Briefcase,
  History,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { formatCurrency, WorkerTypeBadge } from '@/pages/AdminWorkersPage';
import { apiRequest } from '@/lib/api';

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function WorkerProfilePage() {
  const [worker, setWorker] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notLinked, setNotLinked] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotLinked(false);
    try {
      const data = await apiRequest('/workers/me');
      setWorker(data.worker);
    } catch (err) {
      if (err.status === 404) {
        setNotLinked(true);
      } else {
        setError(err.message || 'Could not load your worker profile.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            My Profile
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            View your worker profile, assigned construction site, and wage rate history.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500 shadow-sm">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading your profile...
          </div>
        ) : notLinked ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h2 className="mt-3 text-base font-bold text-slate-900">
              No worker profile linked yet
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Ask your Company Admin to link your login email to your worker profile in the Workers page.
            </p>
          </div>
        ) : !worker ? null : (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                    <User className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      {worker.workerCode}
                    </p>
                    <h2 className="text-xl font-bold text-slate-900">
                      {worker.name}
                    </h2>
                    <p className="flex items-center gap-1 text-sm text-slate-600">
                      <Briefcase className="h-4 w-4 text-amber-600" />
                      {worker.designation}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <WorkerTypeBadge type={worker.workerType} />
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                      worker.status === 'active'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {worker.status}
                  </span>
                </div>
              </div>

              <div className="mt-6 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Current {worker.workerType === 'monthly' ? 'Salary' : 'Daily Wage'}
                  </p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {formatCurrency(worker.wageAmount)}
                    <span className="text-xs font-normal text-slate-500">
                      {worker.workerType === 'monthly' ? ' / month' : ' / day'}
                    </span>
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Phone
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <Phone className="h-4 w-4 text-amber-600" />
                    {worker.phone}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Joining Date
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <Calendar className="h-4 w-4 text-amber-600" />
                    {formatDate(worker.joiningDate)}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Assigned Site
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <MapPin className="h-4 w-4 text-amber-600" />
                    {worker.assignedSite?.name || '—'}
                  </p>
                  {worker.project && (
                    <p className="text-xs text-slate-500">
                      Project: {worker.project.name}
                    </p>
                  )}
                </div>

                {worker.address && (
                  <div className="sm:col-span-2 lg:col-span-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      Address
                    </p>
                    <p className="mt-1 text-sm text-slate-700">
                      {worker.address}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
                <History className="h-5 w-5 text-amber-600" />
                <h2 className="text-base font-bold text-slate-900">
                  My Wage History
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Effective From</th>
                      <th className="px-5 py-3">Type</th>
                      <th className="px-5 py-3">Amount</th>
                      <th className="px-5 py-3">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(worker.wageHistory || []).map((entry) => (
                      <tr key={entry.id}>
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {formatDate(entry.effectiveFrom)}
                        </td>
                        <td className="px-5 py-3">
                          <WorkerTypeBadge type={entry.workerType} />
                        </td>
                        <td className="px-5 py-3 font-semibold text-slate-900">
                          {formatCurrency(entry.amount)}
                          <span className="text-xs font-normal text-slate-500">
                            {entry.workerType === 'monthly' ? '/mo' : '/day'}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {entry.notes || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}

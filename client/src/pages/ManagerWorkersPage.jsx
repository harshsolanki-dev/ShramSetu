import { useCallback, useEffect, useState } from 'react';
import {
  Search,
  RefreshCw,
  Loader2,
  HardHat,
  Phone,
  MapPin,
  Briefcase,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { WorkerTypeBadge } from '@/pages/AdminWorkersPage';
import { apiRequest } from '@/lib/api';

export default function ManagerWorkersPage() {
  const [workers, setWorkers] = useState([]);
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [siteFilter, setSiteFilter] = useState('');

  useEffect(() => {
    apiRequest('/sites/my')
      .then((data) => setSites(data.sites || []))
      .catch(() => {});
  }, []);

  const loadWorkers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (typeFilter) params.set('workerType', typeFilter);
      if (siteFilter) params.set('siteId', siteFilter);
      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest(`/workers/my${query}`);
      setWorkers(data.workers || []);
    } catch (err) {
      setError(err.message || 'Could not load workers on your sites.');
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, siteFilter]);

  useEffect(() => {
    loadWorkers();
  }, [loadWorkers]);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              My Workers
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Workers assigned to your construction sites. Wage and salary details are restricted to Company Admins.
            </p>
          </div>
          <button
            type="button"
            onClick={loadWorkers}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, code, phone, or designation..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            >
              <option value="">All types</option>
              <option value="daily">Daily</option>
              <option value="monthly">Monthly</option>
            </select>

            <select
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            >
              <option value="">All my sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500 shadow-sm">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading your workers...
          </div>
        ) : workers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <HardHat className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              No workers found
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {search || typeFilter || siteFilter
                ? 'Try clearing your search or filters.'
                : 'Workers assigned to your sites by the Company Admin will appear here.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {workers.map((w) => (
              <div
                key={w.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      {w.workerCode}
                    </p>
                    <h2 className="text-base font-bold text-slate-900">
                      {w.name}
                    </h2>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                      w.status === 'active'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {w.status}
                  </span>
                </div>

                <div className="mt-3 space-y-1.5 text-sm text-slate-600">
                  <p className="flex items-center gap-1.5">
                    <Briefcase className="h-4 w-4 text-amber-600" />
                    {w.designation}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Phone className="h-4 w-4 text-amber-600" />
                    {w.phone}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-amber-600" />
                    <span>
                      {w.assignedSite?.name || '—'}
                      {w.project ? ` (${w.project.name})` : ''}
                    </span>
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <WorkerTypeBadge type={w.workerType} />
                  <span className="text-xs text-slate-400">
                    {w.linkedUser ? 'Has app login' : 'No app login'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}

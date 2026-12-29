import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  UserPlus,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Eye,
  UserX,
  UserCheck,
  HardHat,
  Link2,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import WorkerFormModal from '@/components/workers/WorkerFormModal';
import { apiRequest } from '@/lib/api';

export function formatCurrency(amount) {
  if (amount === undefined || amount === null) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function WorkerTypeBadge({ type }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
        type === 'monthly'
          ? 'bg-indigo-100 text-indigo-800'
          : 'bg-amber-100 text-amber-800'
      }`}
    >
      {type}
    </span>
  );
}

export default function AdminWorkersPage() {
  const [workers, setWorkers] = useState([]);
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editingWorker, setEditingWorker] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    apiRequest('/sites')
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
      if (statusFilter) params.set('status', statusFilter);
      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest(`/workers${query}`);
      setWorkers(data.workers || []);
    } catch (err) {
      setError(err.message || 'Could not load workers.');
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, siteFilter, statusFilter]);

  useEffect(() => {
    loadWorkers();
  }, [loadWorkers]);

  const handleToggleStatus = async (worker) => {
    const nextStatus = worker.status === 'active' ? 'inactive' : 'active';
    const verb = nextStatus === 'active' ? 'reactivate' : 'deactivate';
    if (!window.confirm(`Are you sure you want to ${verb} ${worker.name}?`)) {
      return;
    }

    setBusyId(worker.id);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/workers/${worker.id}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setNotice(data.message);
      await loadWorkers();
    } catch (err) {
      setError(err.message || `Could not ${verb} worker.`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Workers
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage monthly and daily wage workers, wage history, assigned sites, and optional app logins.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadWorkers}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingWorker(null);
                setShowModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
            >
              <UserPlus className="h-4 w-4" />
              Add Worker
            </button>
          </div>
        </div>

        {notice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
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
              <option value="">All sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Worker</th>
                  <th className="px-4 py-3">Site &amp; Project</th>
                  <th className="px-4 py-3">Type / Rate</th>
                  <th className="px-4 py-3">Login</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-600" />
                    </td>
                  </tr>
                ) : workers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center">
                      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                        <HardHat className="h-5 w-5" />
                      </div>
                      <p className="mt-3 text-sm font-semibold text-slate-900">
                        No workers found
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {search || typeFilter || siteFilter || statusFilter
                          ? 'Try clearing your search or filters.'
                          : 'Add your first worker (with or without a login account).'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  workers.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <Link
                          to={`/admin/workers/${w.id}`}
                          className="font-semibold text-slate-900 hover:text-amber-700"
                        >
                          {w.name}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {w.workerCode} · {w.designation}
                        </p>
                        <p className="text-xs text-slate-400">{w.phone}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">
                          {w.assignedSite?.name || '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {w.project?.name || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <WorkerTypeBadge type={w.workerType} />
                        <p className="mt-1 text-xs font-semibold text-slate-800">
                          {formatCurrency(w.wageAmount)}
                          <span className="font-normal text-slate-500">
                            {w.workerType === 'monthly' ? '/mo' : '/day'}
                          </span>
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {w.linkedUser ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <Link2 className="h-3.5 w-3.5" />
                            {w.linkedUser.email}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">No login</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                            w.status === 'active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {w.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/admin/workers/${w.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Profile
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingWorker(w);
                              setShowModal(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={busyId === w.id}
                            onClick={() => handleToggleStatus(w)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-60 ${
                              w.status === 'active'
                                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            {w.status === 'active' ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                Activate
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showModal && (
        <WorkerFormModal
          worker={editingWorker}
          onClose={() => {
            setShowModal(false);
            setEditingWorker(null);
          }}
          onSaved={async (data) => {
            setShowModal(false);
            setEditingWorker(null);
            setNotice(data.message || 'Worker saved successfully.');
            await loadWorkers();
          }}
        />
      )}
    </AppLayout>
  );
}

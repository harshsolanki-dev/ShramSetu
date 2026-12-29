import { useCallback, useEffect, useState } from 'react';
import {
  TrendingUp,
  Plus,
  RefreshCw,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Pencil,
  X,
  Calendar,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { apiRequest } from '@/lib/api';

const STATUS_BADGE = {
  Pending: 'bg-slate-100 text-slate-700',
  'In Progress': 'bg-sky-100 text-sky-800',
  Completed: 'bg-emerald-100 text-emerald-800',
};

function todayInputIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function toDateInput(val) {
  if (!val) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(val));
}

function fmtDate(val) {
  if (!val) return '—';
  return new Date(val).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function ProgressBar({ percent, delayed }) {
  const clamped = Math.max(0, Math.min(100, Number(percent || 0)));
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div
        className={`h-full rounded-full transition-all ${
          clamped >= 100
            ? 'bg-emerald-600'
            : delayed
            ? 'bg-rose-500'
            : 'bg-amber-600'
        }`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export default function ProgressPage() {
  const [projects, setProjects] = useState([]);
  const [sites, setSites] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [totals, setTotals] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters
  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [delayedOnly, setDelayedOnly] = useState(false);

  // Add / Edit modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [siteId, setSiteId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState(todayInputIST());
  const [weight, setWeight] = useState('25');
  const [status, setStatus] = useState('Pending');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (siteFilter) params.set('siteId', siteFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (delayedOnly) params.set('delayed', 'true');
      const qs = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest(`/milestones/summary${qs}`);
      setProjects(data.projects || []);
      setSites(data.sites || []);
      setMilestones(data.milestones || []);
      setTotals(data.totals || null);
    } catch (err) {
      setError(err.message || 'Could not load milestones & progress.');
    } finally {
      setLoading(false);
    }
  }, [siteFilter, statusFilter, delayedOnly]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setSiteId(siteFilter || sites[0]?.siteId || '');
    setTitle('');
    setDescription('');
    setDeadline(todayInputIST());
    setWeight('25');
    setStatus('Pending');
    setShowModal(true);
  };

  const openEdit = (m) => {
    setEditing(m);
    setSiteId(m.siteId);
    setTitle(m.title);
    setDescription(m.description || '');
    setDeadline(toDateInput(m.deadline));
    setWeight(String(m.weight));
    setStatus(m.status);
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = editing
        ? {
            title: title.trim(),
            description: description.trim(),
            deadline,
            weight: Number(weight),
            status,
          }
        : {
            siteId,
            title: title.trim(),
            description: description.trim(),
            deadline,
            weight: Number(weight),
            status,
          };
      const data = editing
        ? await apiRequest(`/milestones/${editing.id}`, {
            method: 'PATCH',
            body: payload,
          })
        : await apiRequest('/milestones', {
            method: 'POST',
            body: payload,
          });
      setShowModal(false);
      setNotice(data.message);
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not save milestone.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickComplete = async (m) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const next = m.status === 'Completed' ? 'In Progress' : 'Completed';
      const data = await apiRequest(`/milestones/${m.id}`, {
        method: 'PATCH',
        body: { status: next },
      });
      setNotice(data.message);
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not update milestone.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Milestones &amp; Progress
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Track weighted milestones per site. Progress is calculated on the server as Completed Weight ÷ Total Weight × 100.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreate}
              disabled={sites.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add Milestone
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

        {/* Summary KPIs */}
        {totals && (
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Total Milestones</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{totals.milestoneCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Completed</p>
              <p className="mt-1 text-xl font-bold text-emerald-700">{totals.completedCount}</p>
            </div>
            <button
              type="button"
              onClick={() => setDelayedOnly((v) => !v)}
              className={`rounded-xl border p-4 text-left shadow-sm transition ${
                delayedOnly
                  ? 'border-rose-400 bg-rose-50 ring-2 ring-rose-500/20'
                  : 'border-slate-200 bg-white hover:border-rose-200'
              }`}
            >
              <p className="flex items-center gap-1 text-xs font-medium text-rose-700">
                <AlertTriangle className="h-3.5 w-3.5" />
                Delayed
              </p>
              <p className="mt-1 text-xl font-bold text-rose-700">{totals.delayedCount}</p>
            </button>
          </div>
        )}

        {/* Project & Site Progress Bars */}
        {loading && projects.length === 0 ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading progress...
          </div>
        ) : projects.length > 0 ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {projects.map((p) => (
              <div
                key={p.projectId}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Project · {p.projectCode}
                    </p>
                    <h2 className="text-base font-bold text-slate-900">{p.projectName}</h2>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-bold text-amber-700">{p.progressPercent}%</p>
                    <p className="text-[11px] text-slate-500">
                      {p.completedWeight} / {p.totalWeight} wt
                    </p>
                  </div>
                </div>
                <div className="mt-2.5">
                  <ProgressBar percent={p.progressPercent} delayed={p.delayedCount > 0} />
                </div>

                {/* Sites inside project */}
                {p.sites.length > 0 && (
                  <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3">
                    {p.sites.map((s) => (
                      <div key={s.siteId}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">
                            {s.siteName}{' '}
                            {s.delayedCount > 0 && (
                              <span className="ml-1 rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                                {s.delayedCount} delayed
                              </span>
                            )}
                          </span>
                          <span className="font-semibold text-slate-900">
                            {s.progressPercent}%{' '}
                            <span className="font-normal text-slate-400">
                              ({s.completedCount}/{s.milestoneCount})
                            </span>
                          </span>
                        </div>
                        <ProgressBar percent={s.progressPercent} delayed={s.delayedCount > 0} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : null}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All sites</option>
            {sites.map((s) => (
              <option key={s.siteId} value={s.siteId}>
                {s.siteName}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All statuses</option>
            <option value="Pending">Pending</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
          </select>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={delayedOnly}
              onChange={(e) => setDelayedOnly(e.target.checked)}
              className="rounded border-slate-300 text-rose-600"
            />
            Delayed only
          </label>
        </div>

        {/* Milestones Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Milestone &amp; Site</th>
                <th className="px-4 py-3">Weight</th>
                <th className="px-4 py-3">Deadline</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Completed Date</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {milestones.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    <TrendingUp className="mx-auto mb-2 h-7 w-7 text-amber-600" />
                    No milestones yet. Add milestones to track site and project progress.
                  </td>
                </tr>
              ) : (
                milestones.map((m) => (
                  <tr key={m.id} className={m.isDelayed ? 'bg-rose-50/40' : ''}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{m.title}</p>
                      <p className="text-xs text-slate-500">
                        {m.site?.name} {m.project?.name ? `· ${m.project.name}` : ''}
                      </p>
                      {m.description && (
                        <p className="mt-0.5 text-xs text-slate-400">{m.description}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800">{m.weight}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="inline-flex items-center gap-1 text-slate-700">
                        <Calendar className="h-3.5 w-3.5" />
                        {fmtDate(m.deadline)}
                      </span>
                      {m.isDelayed && (
                        <span className="mt-1 block w-fit rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                          Delayed ({m.daysDelayed}d)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          STATUS_BADGE[m.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {m.completedDate ? fmtDate(m.completedDate) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleQuickComplete(m)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                            m.status === 'Completed'
                              ? 'border border-slate-200 text-slate-700 hover:bg-slate-100'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {m.status === 'Completed' ? 'Undo' : 'Complete'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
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

      {/* Add / Edit Milestone Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editing ? 'Edit Milestone' : 'Add Milestone'}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-3">
              {!editing && (
                <div>
                  <label className="block text-sm font-medium text-slate-700">Site</label>
                  <select
                    required
                    value={siteId}
                    onChange={(e) => setSiteId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select site...</option>
                    {sites.map((s) => (
                      <option key={s.siteId} value={s.siteId}>
                        {s.siteName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700">Title</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Foundation Concrete Pouring"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Description <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Weight</label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="any"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Deadline</label>
                  <input
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60">
                  {editing ? 'Save Changes' : 'Add Milestone'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

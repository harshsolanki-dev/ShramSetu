import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Pencil,
  UserX,
  UserCheck,
  Phone,
  MapPin,
  Calendar,
  Briefcase,
  Link2,
  History,
  Loader2,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import WorkerFormModal from '@/components/workers/WorkerFormModal';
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

export default function AdminWorkerDetailPage() {
  const { id } = useParams();

  const [worker, setWorker] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showEdit, setShowEdit] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadWorker = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/workers/${id}`);
      setWorker(data.worker);
    } catch (err) {
      setError(err.message || 'Could not load worker profile.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadWorker();
  }, [loadWorker]);

  const handleToggleStatus = async () => {
    if (!worker) return;
    const nextStatus = worker.status === 'active' ? 'inactive' : 'active';
    const verb = nextStatus === 'active' ? 'reactivate' : 'deactivate';
    if (!window.confirm(`Are you sure you want to ${verb} ${worker.name}?`)) {
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/workers/${worker.id}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setNotice(data.message);
      setWorker(data.worker);
    } catch (err) {
      setError(err.message || `Could not ${verb} worker.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <Link
          to="/admin/workers"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-amber-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to workers
        </Link>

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

        {loading ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500 shadow-sm">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading worker profile...
          </div>
        ) : !worker ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
            Worker profile not found.
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      {worker.workerCode}
                    </span>
                    <WorkerTypeBadge type={worker.workerType} />
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                        worker.status === 'active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {worker.status}
                    </span>
                  </div>
                  <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
                    {worker.name}
                  </h1>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
                    <Briefcase className="h-4 w-4 text-amber-600" />
                    {worker.designation}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEdit(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Pencil className="h-4 w-4" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleToggleStatus}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition disabled:opacity-60 ${
                      worker.status === 'active'
                        ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {worker.status === 'active' ? (
                      <>
                        <UserX className="h-4 w-4" />
                        Deactivate
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-4 w-4" />
                        Reactivate
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="mt-6 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Current Rate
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
                    Linked Login
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <Link2 className="h-4 w-4 text-amber-600" />
                    {worker.linkedUser ? worker.linkedUser.email : 'None (no login)'}
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Assigned Site &amp; Project
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <MapPin className="h-4 w-4 text-amber-600" />
                    {worker.assignedSite?.name || '—'}
                    {worker.project ? ` — ${worker.project.name}` : ''}
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Address
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    {worker.address || '—'}
                  </p>
                </div>
              </div>
            </div>

            {/* Wage History */}
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
                <History className="h-5 w-5 text-amber-600" />
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Wage History
                  </h2>
                  <p className="text-xs text-slate-500">
                    Used by Payroll so past pay periods always calculate with the rate effective on those dates.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Effective From</th>
                      <th className="px-5 py-3">Type</th>
                      <th className="px-5 py-3">Amount</th>
                      <th className="px-5 py-3">Notes</th>
                      <th className="px-5 py-3">Updated By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(worker.wageHistory || []).length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-5 py-8 text-center text-slate-500"
                        >
                          No wage history entries yet.
                        </td>
                      </tr>
                    ) : (
                      worker.wageHistory.map((entry) => (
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
                          <td className="px-5 py-3 text-slate-500">
                            {entry.updatedBy?.name || 'System'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      {showEdit && worker && (
        <WorkerFormModal
          worker={worker}
          onClose={() => setShowEdit(false)}
          onSaved={async (data) => {
            setShowEdit(false);
            setNotice(data.message || 'Worker updated successfully.');
            setWorker(data.worker);
          }}
        />
      )}
    </AppLayout>
  );
}

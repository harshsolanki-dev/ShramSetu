import { useCallback, useEffect, useState } from 'react';
import {
  ClipboardList,
  RefreshCw,
  Loader2,
  AlertCircle,
  AlertTriangle,
  Play,
  CheckCircle2,
  Calendar,
  MapPin,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { apiRequest } from '@/lib/api';

const PRIORITY_STYLE = {
  Low: 'bg-slate-100 text-slate-700',
  Medium: 'bg-sky-100 text-sky-800',
  High: 'bg-orange-100 text-orange-800',
  Urgent: 'bg-rose-100 text-rose-700',
};

const STATUS_STYLE = {
  Pending: 'bg-slate-100 text-slate-700',
  Assigned: 'bg-amber-100 text-amber-800',
  'In Progress': 'bg-sky-100 text-sky-800',
  Completed: 'bg-emerald-100 text-emerald-800',
};

function fmtDate(val) {
  if (!val) return '—';
  return new Date(val).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function WorkerTasksPage() {
  const [tasks, setTasks] = useState([]);
  const [summary, setSummary] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [notLinked, setNotLinked] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotLinked(false);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const data = await apiRequest(`/tasks/my${qs}`);
      setTasks(data.tasks || []);
      setSummary(data.summary || null);
    } catch (err) {
      if (err.status === 404) setNotLinked(true);
      else setError(err.message || 'Could not load your tasks.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleAdvanceStatus = async (taskId, nextStatus) => {
    setBusyId(taskId);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/tasks/${taskId}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setNotice(data.message);
      await loadTasks();
    } catch (err) {
      setError(err.message || 'Could not update task status.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              My Tasks
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              View work assigned to you and update progress from Assigned → In Progress → Completed.
            </p>
          </div>
          <button
            type="button"
            onClick={loadTasks}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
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

        {loading && !summary ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-14 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading your tasks...
          </div>
        ) : notLinked ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-amber-700" />
            <h2 className="mt-3 text-base font-bold text-slate-900">
              No worker profile linked yet
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Ask your Company Admin to link your login account to your worker profile.
            </p>
          </div>
        ) : (
          <>
            {summary && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
                  <p className="text-xs text-slate-500">Assigned</p>
                  <p className="mt-0.5 text-xl font-bold text-amber-700">{summary.assigned}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
                  <p className="text-xs text-slate-500">In Progress</p>
                  <p className="mt-0.5 text-xl font-bold text-sky-700">{summary.inProgress}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
                  <p className="text-xs text-slate-500">Completed</p>
                  <p className="mt-0.5 text-xl font-bold text-emerald-700">{summary.completed}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
                  <p className="text-xs text-rose-600">Overdue</p>
                  <p className="mt-0.5 text-xl font-bold text-rose-700">{summary.overdue}</p>
                </div>
              </div>
            )}

            {/* Status filter pills */}
            <div className="flex flex-wrap gap-2">
              {['', 'Assigned', 'In Progress', 'Completed'].map((st) => (
                <button
                  key={st || 'all'}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    statusFilter === st
                      ? 'bg-amber-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {st || 'All Tasks'}
                </button>
              ))}
            </div>

            {tasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                <ClipboardList className="mx-auto h-8 w-8 text-amber-600" />
                <h2 className="mt-3 text-base font-semibold text-slate-900">
                  No tasks assigned
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Tasks assigned to you by your Site Manager or Admin will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {tasks.map((t) => (
                  <div
                    key={t.id}
                    className={`rounded-xl border bg-white p-4 shadow-sm ${
                      t.isOverdue ? 'border-rose-300' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          STATUS_STYLE[t.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {t.status}
                      </span>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          PRIORITY_STYLE[t.priority] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {t.priority}
                      </span>
                      {t.isOverdue && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                          <AlertTriangle className="h-3 w-3" />
                          Overdue ({t.daysOverdue}d)
                        </span>
                      )}
                    </div>

                    <h2 className="mt-2 text-base font-bold text-slate-900">
                      {t.title}
                    </h2>
                    {t.description && (
                      <p className="mt-1 text-sm text-slate-600">{t.description}</p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {t.site?.name || '—'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        Due:{' '}
                        <strong className={t.isOverdue ? 'text-rose-700' : 'text-slate-700'}>
                          {fmtDate(t.deadline)}
                        </strong>
                      </span>
                    </div>

                    {t.lastReopenReason && t.status !== 'Completed' && (
                      <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        <strong>Reopened by manager:</strong> {t.lastReopenReason}
                      </div>
                    )}

                    {t.hasStarted === false && t.status !== 'Completed' && (
                      <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                        Starts on <strong>{fmtDate(t.startDate)}</strong> (IST). You can start or complete this task on or after its start date.
                      </div>
                    )}

                    {/* Touch-friendly status progression */}
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      {t.status === 'Assigned' && (
                        <button
                          type="button"
                          disabled={busyId === t.id || t.hasStarted === false}
                          title={
                            t.hasStarted === false
                              ? `Cannot start before ${fmtDate(t.startDate)} (IST)`
                              : 'Start this task'
                          }
                          onClick={() => handleAdvanceStatus(t.id, 'In Progress')}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                        >
                          {busyId === t.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Play className="h-4 w-4" />
                          )}
                          Start Task (In Progress)
                        </button>
                      )}
                      {t.status === 'In Progress' && (
                        <button
                          type="button"
                          disabled={busyId === t.id || t.hasStarted === false}
                          title={
                            t.hasStarted === false
                              ? `Cannot complete before ${fmtDate(t.startDate)} (IST)`
                              : 'Mark this task completed'
                          }
                          onClick={() => handleAdvanceStatus(t.id, 'Completed')}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                        >
                          {busyId === t.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4" />
                          )}
                          Mark Completed
                        </button>
                      )}
                      {t.status === 'Completed' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          Completed on {fmtDate(t.completedAt)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}

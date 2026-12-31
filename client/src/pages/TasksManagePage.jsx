import { useCallback, useEffect, useState } from 'react';
import {
  ClipboardList,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  AlertTriangle,
  Pencil,
  RotateCcw,
  CheckCircle2,
  Play,
  History,
  X,
  Sparkles,
  UserX,
  Calendar,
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

const ATT_BADGE = {
  present: ['Present', 'bg-emerald-100 text-emerald-800'],
  half_day: ['Half Day', 'bg-amber-100 text-amber-800'],
  unmarked: ['Unmarked', 'bg-slate-100 text-slate-600'],
  absent: ['Absent', 'bg-rose-100 text-rose-700'],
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

export default function TasksManagePage() {
  const [tasks, setTasks] = useState([]);
  const [summary, setSummary] = useState(null);
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  // Create / Edit modal
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [siteId, setSiteId] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [startDate, setStartDate] = useState(todayInputIST());
  const [deadline, setDeadline] = useState(todayInputIST());
  const [assignedWorkerIds, setAssignedWorkerIds] = useState([]);
  const [designationHint, setDesignationHint] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  // Reopen modal
  const [reopenTarget, setReopenTarget] = useState(null);
  const [reopenReason, setReopenReason] = useState('');
  const [reopenStatus, setReopenStatus] = useState('In Progress');

  // Audit modal
  const [auditTarget, setAuditTarget] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);

  useEffect(() => {
    apiRequest('/sites')
      .then((d) => setSites(d.sites || []))
      .catch(() => {});
  }, []);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (siteFilter) params.set('siteId', siteFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      if (overdueOnly) params.set('overdue', 'true');
      const qs = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest(`/tasks${qs}`);
      setTasks(data.tasks || []);
      setSummary(data.summary || null);
    } catch (err) {
      setError(err.message || 'Could not load tasks.');
    } finally {
      setLoading(false);
    }
  }, [search, siteFilter, statusFilter, priorityFilter, overdueOnly]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const loadSuggestions = useCallback(async (selectedSiteId, designation) => {
    if (!selectedSiteId) {
      setSuggestions([]);
      return;
    }
    setLoadingSuggestions(true);
    try {
      const params = new URLSearchParams({ siteId: selectedSiteId });
      if (designation.trim()) params.set('designation', designation.trim());
      const data = await apiRequest(`/tasks/suggestions?${params.toString()}`);
      setSuggestions(data.suggestions || []);
    } catch {
      setSuggestions([]);
    } finally {
      setLoadingSuggestions(false);
    }
  }, []);

  useEffect(() => {
    if (showForm && siteId) {
      loadSuggestions(siteId, designationHint);
    }
  }, [showForm, siteId, designationHint, loadSuggestions]);

  const openCreate = () => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    const defaultSite = siteFilter || sites[0]?.id || '';
    setSiteId(defaultSite);
    setPriority('Medium');
    setStartDate(todayInputIST());
    setDeadline(todayInputIST());
    setAssignedWorkerIds([]);
    setDesignationHint('');
    setShowForm(true);
  };

  const openEdit = (task) => {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description || '');
    setSiteId(task.siteId);
    setPriority(task.priority);
    setStartDate(toDateInput(task.startDate));
    setDeadline(toDateInput(task.deadline));
    setAssignedWorkerIds((task.assignedWorkerIds || []).map(String));
    setDesignationHint('');
    setShowForm(true);
  };

  const toggleWorker = (wId) => {
    const idStr = String(wId);
    setAssignedWorkerIds((prev) =>
      prev.includes(idStr) ? prev.filter((x) => x !== idStr) : [...prev, idStr]
    );
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    if (deadline < startDate) {
      setError('Deadline cannot be before start date.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        siteId,
        priority,
        startDate,
        deadline,
        assignedWorkerIds,
      };
      const data = editingTask
        ? await apiRequest(`/tasks/${editingTask.id}`, {
            method: 'PATCH',
            body: payload,
          })
        : await apiRequest('/tasks', {
            method: 'POST',
            body: payload,
          });
      setShowForm(false);
      const warnText =
        Array.isArray(data.warnings) && data.warnings.length > 0
          ? ` ${data.warnings.join(' ')}`
          : '';
      setNotice(`${data.message}${warnText}`);
      await loadTasks();
    } catch (err) {
      setError(err.message || 'Could not save task.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStatus = async (taskId, nextStatus) => {
    setBusy(true);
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
      setBusy(false);
    }
  };

  const handleReopen = async (e) => {
    e.preventDefault();
    if (!reopenTarget) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/tasks/${reopenTarget.id}/reopen`, {
        method: 'POST',
        body: {
          reason: reopenReason.trim(),
          targetStatus: reopenStatus,
        },
      });
      setReopenTarget(null);
      setReopenReason('');
      setNotice(data.message);
      await loadTasks();
    } catch (err) {
      setError(err.message || 'Could not reopen task.');
    } finally {
      setBusy(false);
    }
  };

  const openAudit = async (task) => {
    setAuditTarget(task);
    setAuditLogs([]);
    setAuditLoading(true);
    try {
      const data = await apiRequest(`/tasks/${task.id}/audit-logs`);
      setAuditLogs(data.logs || []);
    } catch (err) {
      setError(err.message || 'Could not load task history.');
    } finally {
      setAuditLoading(false);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Task Management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Assign site work to active workers (including workers without logins), track overdue deadlines, and update progress.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={loadTasks}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
            >
              <Plus className="h-4 w-4" />
              New Task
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

        {summary && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Total Tasks</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{summary.total}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Assigned</p>
              <p className="mt-1 text-xl font-bold text-amber-700">{summary.assigned}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">In Progress</p>
              <p className="mt-1 text-xl font-bold text-sky-700">{summary.inProgress}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Completed</p>
              <p className="mt-1 text-xl font-bold text-emerald-700">{summary.completed}</p>
            </div>
            <button
              type="button"
              onClick={() => setOverdueOnly((v) => !v)}
              className={`col-span-2 rounded-xl border p-4 text-left shadow-sm transition sm:col-span-1 ${
                overdueOnly
                  ? 'border-rose-400 bg-rose-50 ring-2 ring-rose-500/20'
                  : 'border-slate-200 bg-white hover:border-rose-200'
              }`}
            >
              <p className="flex items-center gap-1 text-xs font-medium text-rose-700">
                <AlertTriangle className="h-3.5 w-3.5" />
                Overdue
              </p>
              <p className="mt-1 text-xl font-bold text-rose-700">{summary.overdue}</p>
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search task title or description..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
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
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All statuses</option>
            <option value="Pending">Pending</option>
            <option value="Assigned">Assigned</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All priorities</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
              className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
            />
            Overdue only
          </label>
        </div>

        {/* Task List */}
        {loading ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-14 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading tasks...
          </div>
        ) : tasks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <ClipboardList className="mx-auto h-8 w-8 text-amber-600" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              No tasks found
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Create a new task and assign active site workers to get started.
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
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">
                        {t.title}
                      </h3>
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
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                          <AlertTriangle className="h-3 w-3" />
                          Overdue ({t.daysOverdue}d)
                        </span>
                      )}
                    </div>

                    {t.description && (
                      <p className="mt-1 text-sm text-slate-600">{t.description}</p>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>
                        Site: <strong className="text-slate-700">{t.site?.name || '—'}</strong>
                        {t.project?.name ? ` (${t.project.name})` : ''}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {fmtDate(t.startDate)} →{' '}
                        <strong className={t.isOverdue ? 'text-rose-700' : 'text-slate-700'}>
                          {fmtDate(t.deadline)}
                        </strong>
                      </span>
                    </div>

                    {/* Assigned workers */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {(t.assignedWorkers || []).length === 0 ? (
                        <span className="text-xs italic text-slate-400">
                          Unassigned
                        </span>
                      ) : (
                        t.assignedWorkers.map((w) => (
                          <span
                            key={w.id}
                            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-700"
                          >
                            <strong>{w.name}</strong>
                            <span className="text-slate-400">({w.designation})</span>
                            {!w.hasLogin && (
                              <span
                                className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1 py-0.5 text-[10px] font-medium text-amber-800"
                                title="Worker has no login account — manager updates status on their behalf"
                              >
                                <UserX className="h-2.5 w-2.5" />
                                No login
                              </span>
                            )}
                          </span>
                        ))
                      )}
                    </div>

                    {t.lastReopenReason && (
                      <p className="mt-2 text-xs text-amber-800">
                        <strong>Last reopened:</strong> {t.lastReopenReason}
                      </p>
                    )}

                    {t.hasStarted === false && t.status !== 'Completed' && (
                      <p className="mt-2 text-xs text-slate-500">
                        Starts on <strong>{fmtDate(t.startDate)}</strong> (IST) — cannot be moved to In Progress or Completed before the start date.
                      </p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {t.status !== 'Completed' && t.status !== 'In Progress' && (
                      <button
                        type="button"
                        disabled={busy || t.hasStarted === false}
                        title={
                          t.hasStarted === false
                            ? `Cannot start before ${fmtDate(t.startDate)} (IST)`
                            : 'Move task to In Progress'
                        }
                        onClick={() => handleQuickStatus(t.id, 'In Progress')}
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-medium text-sky-800 hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Start
                      </button>
                    )}
                    {t.status !== 'Completed' && (
                      <button
                        type="button"
                        disabled={busy || t.hasStarted === false}
                        title={
                          t.hasStarted === false
                            ? `Cannot complete before ${fmtDate(t.startDate)} (IST)`
                            : 'Mark task Completed'
                        }
                        onClick={() => handleQuickStatus(t.id, 'Completed')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Complete
                      </button>
                    )}
                    {t.status === 'Completed' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setReopenTarget(t);
                          setReopenReason('');
                          setReopenStatus(
                            (t.assignedWorkers || []).length > 0 ? 'In Progress' : 'Pending'
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reopen
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(t)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => openAudit(t)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <History className="h-3.5 w-3.5" />
                      Log
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create / Edit Task Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4">
          <div className="my-8 w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingTask ? 'Edit Task' : 'Create New Task'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Task Title
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Pour 2nd floor slab concrete"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Description{' '}
                  <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Instructions, materials, or safety notes..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Construction Site
                  </label>
                  <select
                    required
                    value={siteId}
                    onChange={(e) => {
                      setSiteId(e.target.value);
                      setAssignedWorkerIds([]);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select a site...</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.project?.name ? `(${s.project.name})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Deadline
                  </label>
                  <input
                    type="date"
                    required
                    min={startDate}
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Rule-based Worker Suggestions */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-amber-600" />
                    <span className="text-sm font-semibold text-slate-900">
                      Assign Workers (Smart Suggestions)
                    </span>
                  </div>
                  <input
                    type="text"
                    value={designationHint}
                    onChange={(e) => setDesignationHint(e.target.value)}
                    placeholder="Filter by trade (e.g. Mason)"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Ranked by designation match, today&apos;s attendance, and fewest open tasks. Only active workers from this site are shown.
                </p>

                <div className="mt-2.5 max-h-48 space-y-1.5 overflow-y-auto">
                  {!siteId ? (
                    <p className="text-xs text-slate-500">Select a site first to see active workers.</p>
                  ) : loadingSuggestions ? (
                    <div className="flex items-center gap-2 py-3 text-xs text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
                      Loading suggested workers...
                    </div>
                  ) : suggestions.length === 0 ? (
                    <p className="text-xs text-slate-500">No active workers assigned to this site.</p>
                  ) : (
                    suggestions.map((w) => {
                      const checked = assignedWorkerIds.includes(String(w.id));
                      const [attLabel, attCls] = ATT_BADGE[w.todayAttendance] || [
                        w.todayAttendance,
                        'bg-slate-100 text-slate-600',
                      ];
                      return (
                        <label
                          key={w.id}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                            checked
                              ? 'border-amber-500 bg-amber-50'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleWorker(w.id)}
                              className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                            />
                            <div>
                              <p className="font-semibold text-slate-900">
                                {w.name}{' '}
                                <span className="font-normal text-slate-500">
                                  ({w.workerCode} · {w.designation})
                                </span>
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${attCls}`}>
                                  {attLabel}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  {w.openTaskCount} open task{w.openTaskCount === 1 ? '' : 's'}
                                </span>
                                {!w.hasLogin && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                                    No login
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          {w.designationMatch && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Match
                            </span>
                          )}
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingTask ? 'Save Changes' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reopen Modal */}
      {reopenTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Reopen Completed Task</h2>
              <button
                type="button"
                onClick={() => setReopenTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">{reopenTarget.title}</p>
            <form onSubmit={handleReopen} className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Move back to
                </label>
                <select
                  value={reopenStatus}
                  onChange={(e) => setReopenStatus(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="In Progress">In Progress</option>
                  {(reopenTarget.assignedWorkers || []).length > 0 && (
                    <option value="Assigned">Assigned</option>
                  )}
                  <option value="Pending">Pending</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Reason (required)
                </label>
                <textarea
                  required
                  minLength={3}
                  rows={3}
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="e.g. Finishing coat incomplete on north wall"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReopenTarget(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  Confirm Reopen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Audit Log Modal */}
      {auditTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Task Activity Log</h2>
              <button
                type="button"
                onClick={() => setAuditTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">{auditTarget.title}</p>
            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
              {auditLoading ? (
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-600" />
              ) : auditLogs.length === 0 ? (
                <p className="text-sm text-slate-500">No status changes or reopens logged yet.</p>
              ) : (
                auditLogs.map((l) => (
                  <div key={l.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex justify-between font-semibold text-slate-900">
                      <span>{l.action}</span>
                      <span className="font-normal text-slate-500">{fmtDate(l.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-slate-600">
                      By {l.performedBy?.name || 'User'} — <em>{l.reason}</em>
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

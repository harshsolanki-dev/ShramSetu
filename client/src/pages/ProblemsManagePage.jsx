import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  Search,
  RefreshCw,
  Loader2,
  Eye,
  CheckCircle2,
  XCircle,
  UserPlus,
  Play,
  Wrench,
  RotateCcw,
  ShieldCheck,
  X,
  History,
  ClipboardPlus,
  ExternalLink,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import ProblemChatPanel from '@/components/ProblemChatPanel';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';

const CATEGORIES = [
  ['wall_concrete', 'Wall / Concrete'],
  ['water_leakage', 'Water Leakage'],
  ['plumbing', 'Plumbing'],
  ['electrical', 'Electrical'],
  ['material_damage', 'Material Damage'],
  ['safety', 'Safety Hazard'],
  ['other_unidentified', 'Other / Unidentified'],
];
const CAT_LABELS = Object.fromEntries(CATEGORIES);

const STATUS_TABS = [
  ['', 'All'],
  ['ai_completed', 'AI Reviewed'],
  ['ai_failed', 'AI Failed'],
  ['under_review', 'Under Review'],
  ['assigned', 'Assigned'],
  ['in_progress', 'In Progress'],
  ['resolved', 'Resolved'],
  ['closed', 'Closed'],
  ['rejected', 'Rejected'],
];

const STATUS_BADGE = {
  submitted: ['Submitted', 'bg-slate-100 text-slate-700'],
  ai_processing: ['AI Analyzing', 'bg-sky-100 text-sky-800'],
  ai_completed: ['AI Reviewed', 'bg-indigo-100 text-indigo-800'],
  ai_failed: ['AI Failed', 'bg-amber-100 text-amber-800'],
  under_review: ['Under Review', 'bg-amber-100 text-amber-800'],
  assigned: ['Assigned', 'bg-sky-100 text-sky-800'],
  in_progress: ['In Progress', 'bg-orange-100 text-orange-800'],
  resolved: ['Resolved', 'bg-emerald-100 text-emerald-800'],
  closed: ['Closed', 'bg-emerald-200 text-emerald-900'],
  rejected: ['Rejected', 'bg-rose-100 text-rose-700'],
};

const SEV_BADGE = {
  Low: 'bg-slate-100 text-slate-700',
  Medium: 'bg-amber-100 text-amber-800',
  High: 'bg-orange-100 text-orange-800',
  Critical: 'bg-rose-100 text-rose-700',
};

function fmtDate(val) {
  if (!val) return '—';
  return new Date(val).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ProblemsManagePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'company_admin';

  const [reports, setReports] = useState([]);
  const [counts, setCounts] = useState({});
  const [sites, setSites] = useState([]);
  const [managers, setManagers] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters
  const [statusTab, setStatusTab] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');

  // Selected report detail modal
  const [detail, setDetail] = useState(null); // { report, activityLogs, assignments }
  const [detailLoading, setDetailLoading] = useState(false);

  // Review form
  const [revCategory, setRevCategory] = useState('');
  const [revSeverity, setRevSeverity] = useState('');
  const [revNotes, setRevNotes] = useState('');

  // Assign form
  const [assignType, setAssignType] = useState('worker');
  const [assignId, setAssignId] = useState('');
  const [assignNotes, setAssignNotes] = useState('');

  // Resolve form
  const [resNotes, setResNotes] = useState('');
  const [resPhotos, setResPhotos] = useState([]);

  // Reject / Reopen reason
  const [actionMode, setActionMode] = useState(null); // 'reject' | 'reopen' | null
  const [actionReason, setActionReason] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest('/sites').catch(() => ({ sites: [] })),
      apiRequest('/workers').catch(() => ({ workers: [] })),
      isAdmin ? apiRequest('/users').catch(() => ({ users: [] })) : Promise.resolve({ users: [] }),
    ]).then(([sRes, wRes, uRes]) => {
      setSites(sRes.sites || []);
      setWorkers((wRes.workers || []).filter((w) => w.status === 'active'));
      setManagers(
        (uRes.users || []).filter((u) => u.role === 'site_manager' && u.isActive)
      );
    });
  }, [isAdmin]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (statusTab) params.set('status', statusTab);
      if (siteFilter) params.set('siteId', siteFilter);
      if (categoryFilter) params.set('category', categoryFilter);
      if (search.trim()) params.set('search', search.trim());
      const qs = params.toString() ? `?${params}` : '';
      const data = await apiRequest(`/problems${qs}`);
      setReports(data.reports || []);
      setCounts(data.countsByStatus || {});
    } catch (err) {
      setError(err.message || 'Could not load problem reports.');
    } finally {
      setLoading(false);
    }
  }, [statusTab, siteFilter, categoryFilter, search]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const openDetail = async (id) => {
    setDetailLoading(true);
    setError('');
    setActionMode(null);
    setActionReason('');
    setResNotes('');
    setResPhotos([]);
    try {
      const data = await apiRequest(`/problems/${id}`);
      setDetail(data);
      const r = data.report;
      setRevCategory(r.adminReview?.correctedCategory || r.aiAnalysis?.category || r.category || '');
      setRevSeverity(r.adminReview?.correctedSeverity || r.aiAnalysis?.severity || 'Medium');
      setRevNotes(r.adminReview?.reviewNotes || '');
      setAssignType('worker');
      setAssignId('');
      setAssignNotes('');
    } catch (err) {
      setError(err.message || 'Could not load report details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshDetailAndList = async (id, msg) => {
    if (msg) setNotice(msg);
    await Promise.all([loadReports(), openDetail(id)]);
  };

  const handleReview = async (e) => {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest(`/problems/${detail.report.id}/review`, {
        method: 'PATCH',
        body: {
          correctedCategory: revCategory,
          correctedSeverity: revSeverity,
          reviewNotes: revNotes.trim(),
        },
      });
      await refreshDetailAndList(detail.report.id, res.message);
    } catch (err) {
      setError(err.message || 'Could not save review.');
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!detail || !assignId) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest(`/problems/${detail.report.id}/assign`, {
        method: 'POST',
        body: {
          assigneeType: assignType,
          assigneeId: assignId,
          notes: assignNotes.trim(),
        },
      });
      await refreshDetailAndList(detail.report.id, res.message);
    } catch (err) {
      setError(err.message || 'Could not assign report.');
    } finally {
      setBusy(false);
    }
  };

  const handleStart = async () => {
    if (!detail) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest(`/problems/${detail.report.id}/start`, {
        method: 'POST',
      });
      await refreshDetailAndList(detail.report.id, res.message);
    } catch (err) {
      setError(err.message || 'Could not start work.');
    } finally {
      setBusy(false);
    }
  };

  const handleResolve = async (e) => {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('notes', resNotes.trim());
      for (const f of resPhotos) fd.append('afterPhotos', f);
      const res = await apiRequest(`/problems/${detail.report.id}/resolve`, {
        method: 'POST',
        body: fd,
      });
      await refreshDetailAndList(detail.report.id, res.message);
    } catch (err) {
      setError(err.message || 'Could not submit resolution.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyClose = async () => {
    if (!detail) return;
    if (!window.confirm('Verify resolution and permanently CLOSE this problem report?')) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest(`/problems/${detail.report.id}/verify-close`, {
        method: 'POST',
        body: { notes: 'Verified by Admin' },
      });
      await refreshDetailAndList(detail.report.id, res.message);
    } catch (err) {
      setError(err.message || 'Could not verify and close report.');
    } finally {
      setBusy(false);
    }
  };

  const handleReasonAction = async (e) => {
    e.preventDefault();
    if (!detail || !actionMode) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest(`/problems/${detail.report.id}/${actionMode}`, {
        method: 'POST',
        body: { reason: actionReason.trim() },
      });
      setActionMode(null);
      setActionReason('');
      await refreshDetailAndList(detail.report.id, res.message);
    } catch (err) {
      setError(err.message || `Could not ${actionMode} report.`);
    } finally {
      setBusy(false);
    }
  };

  const handleRetryAi = async () => {
    if (!detail) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest(`/problems/${detail.report.id}/retry-ai`, {
        method: 'POST',
      });
      await refreshDetailAndList(detail.report.id, res.message);
    } catch (err) {
      setError(err.message || 'Could not retry AI.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTask = async () => {
    if (!detail) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest(`/problems/${detail.report.id}/create-task`, {
        method: 'POST',
        body: {},
      });
      await refreshDetailAndList(detail.report.id, res.message);
    } catch (err) {
      setError(err.message || 'Could not create linked repair task.');
    } finally {
      setBusy(false);
    }
  };

  const r = detail?.report;
  const siteWorkers = r
    ? workers.filter((w) => String(w.assignedSiteId || w.assignedSite?.id) === String(r.siteId))
    : [];

  return (
    <AppLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Problem Management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Review site problem reports &amp; AI triage suggestions, assign managers or workers, track resolutions, and verify closures.
            </p>
          </div>
          <button
            type="button"
            onClick={loadReports}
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

        {/* Status Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
          {STATUS_TABS.map(([key, label]) => {
            const cnt = key ? counts[key] || 0 : Object.values(counts).reduce((a, b) => a + b, 0);
            return (
              <button
                key={key || 'all'}
                type="button"
                onClick={() => setStatusTab(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  statusTab === key
                    ? 'bg-amber-600 text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
                }`}
              >
                {label} ({cnt})
              </button>
            );
          })}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search problem title or description..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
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
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All categories</option>
            {CATEGORIES.map(([val, lbl]) => (
              <option key={val} value={val}>
                {lbl}
              </option>
            ))}
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Problem &amp; Site</th>
                <th className="px-4 py-3">Category / Severity</th>
                <th className="px-4 py-3">Assigned To</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-600" />
                  </td>
                </tr>
              ) : reports.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                    <AlertOctagon className="mx-auto mb-2 h-7 w-7 text-amber-600" />
                    No problem reports match your filters.
                  </td>
                </tr>
              ) : (
                reports.map((rep) => {
                  const [stLabel, stCls] = STATUS_BADGE[rep.status] || [
                    rep.status,
                    'bg-slate-100 text-slate-700',
                  ];
                  const effectiveSev =
                    rep.adminReview?.correctedSeverity || rep.aiAnalysis?.severity || '';
                  return (
                    <tr key={rep.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{rep.title}</p>
                        <p className="text-xs text-slate-500">
                          {rep.site?.name || '—'} · By {rep.reportedBy?.name || 'Worker'} ·{' '}
                          {fmtDate(rep.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium text-slate-700">
                          {CAT_LABELS[rep.adminReview?.correctedCategory || rep.category] || rep.category}
                        </p>
                        {effectiveSev && (
                          <span
                            className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              SEV_BADGE[effectiveSev] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {effectiveSev}
                            {rep.adminReview?.correctedSeverity ? ' (Admin)' : ' (AI)'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {rep.currentAssigneeWorker?.name ||
                          rep.currentAssigneeUser?.name || (
                            <span className="italic text-slate-400">Unassigned</span>
                          )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${stCls}`}>
                          {stLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openDetail(rep.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Review
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Report Detail Modal */}
      {(detail || detailLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4">
          <div className="my-8 max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5">
            {detailLoading || !r ? (
              <div className="flex items-center justify-center py-12 text-sm text-slate-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
                Loading report details...
              </div>
            ) : (
              <>
                {/* Header */}
                <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          (STATUS_BADGE[r.status] || ['', 'bg-slate-100 text-slate-700'])[1]
                        }`}
                      >
                        {(STATUS_BADGE[r.status] || [r.status])[0]}
                      </span>
                      <span className="text-xs text-slate-500">
                        {r.site?.name} ({r.project?.name}) · Reported by{' '}
                        <strong>{r.reportedBy?.name}</strong>
                      </span>
                    </div>
                    <h2 className="mt-1.5 text-lg font-bold text-slate-900">{r.title}</h2>
                    <p className="mt-1 text-sm text-slate-600">{r.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetail(null)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Initial Photos */}
                {r.photos?.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase text-slate-500">
                      Reported Photos ({r.photos.length})
                    </p>
                    <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {r.photos.map((p, idx) => (
                        <a
                          key={p.publicId || idx}
                          href={p.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block overflow-hidden rounded-lg border border-slate-200 aspect-square"
                        >
                          <img src={p.signedUrl} alt={`Report ${idx + 1}`} className="h-full w-full object-cover" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* AI Suggestion (immutable, stored separately from Admin Review) */}
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-indigo-900">
                      AI Triage Output (Suggestion Only)
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                      Not a certified diagnosis
                    </span>
                  </div>
                  {r.aiAnalysis?.status === 'completed' ? (
                    <>
                      <p>
                        Suggested Category:{' '}
                        <strong>{CAT_LABELS[r.aiAnalysis.category] || r.aiAnalysis.category}</strong> ·
                        Suggested Severity: <strong>{r.aiAnalysis.severity}</strong>
                        {r.aiAnalysis.isDangerous && (
                          <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 font-bold text-rose-700">
                            DANGEROUS
                          </span>
                        )}
                      </p>
                      {r.aiAnalysis.visibleObservations?.length > 0 && (
                        <div>
                          <strong>Observations:</strong>
                          <ul className="list-disc pl-4">
                            {r.aiAnalysis.visibleObservations.map((x, i) => (
                              <li key={i}>{x}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {r.aiAnalysis.possibleCauses?.length > 0 && (
                        <div>
                          <strong>Possible Causes:</strong>
                          <ul className="list-disc pl-4">
                            {r.aiAnalysis.possibleCauses.map((x, i) => (
                              <li key={i}>{x}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {r.aiAnalysis.inspectionSteps?.length > 0 && (
                        <div>
                          <strong>Supervisor Inspection Steps:</strong>
                          <ul className="list-disc pl-4">
                            {r.aiAnalysis.inspectionSteps.map((x, i) => (
                              <li key={i}>{x}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {r.aiAnalysis.uncertainty && (
                        <p className="italic text-slate-600">Uncertainty: {r.aiAnalysis.uncertainty}</p>
                      )}
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-amber-800">
                        AI status: <strong>{r.aiAnalysis?.status || 'not_started'}</strong>
                        {r.aiAnalysis?.errorMessage ? ` — ${r.aiAnalysis.errorMessage}` : ''}
                      </span>
                      {['submitted', 'ai_failed'].includes(r.status) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleRetryAi}
                          className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700"
                        >
                          Retry AI
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Admin Review & Severity Correction (separate from AI!) */}
                {!['closed', 'rejected'].includes(r.status) && (
                  <form
                    onSubmit={handleReview}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                  >
                    <h3 className="text-sm font-bold text-slate-900">
                      Supervisor / Admin Review &amp; Correction (stored separately from AI)
                    </h3>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-600">Corrected Category</label>
                        <select
                          value={revCategory}
                          onChange={(e) => setRevCategory(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="">Keep reporter category</option>
                          {CATEGORIES.map(([v, l]) => (
                            <option key={v} value={v}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600">Corrected Severity</label>
                        <select
                          value={revSeverity}
                          onChange={(e) => setRevSeverity(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="">Select severity</option>
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                          <option value="Critical">Critical</option>
                        </select>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={revNotes}
                      onChange={(e) => setRevNotes(e.target.value)}
                      placeholder="Review notes..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      Save Review
                    </button>
                  </form>
                )}

                {/* Assign to Site Manager or Active Site Worker */}
                {!['resolved', 'closed', 'rejected'].includes(r.status) && (
                  <form
                    onSubmit={handleAssign}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <UserPlus className="h-4 w-4 text-amber-600" />
                      Assign Report
                    </h3>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <select
                        value={assignType}
                        onChange={(e) => {
                          setAssignType(e.target.value);
                          setAssignId('');
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="worker">Active Worker (same site)</option>
                        {isAdmin && <option value="site_manager">Site Manager</option>}
                      </select>
                      <select
                        required
                        value={assignId}
                        onChange={(e) => setAssignId(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Select assignee...</option>
                        {assignType === 'worker'
                          ? siteWorkers.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name} ({w.workerCode} · {w.designation})
                              </option>
                            ))
                          : managers.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({m.email})
                              </option>
                            ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={assignNotes}
                      onChange={(e) => setAssignNotes(e.target.value)}
                      placeholder="Assignment instructions (optional)"
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy || !assignId}
                      className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                    >
                      Assign
                    </button>
                  </form>
                )}

                {/* Start / Resolve / Verify & Close / Reopen / Reject Actions */}
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="text-sm font-bold text-slate-900">Workflow &amp; Resolution</h3>

                  {['assigned', 'under_review'].includes(r.status) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleStart}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Mark In Progress
                    </button>
                  )}

                  {['in_progress', 'assigned'].includes(r.status) && (
                    <form onSubmit={handleResolve} className="space-y-2 border-t border-slate-100 pt-3">
                      <label className="block text-xs font-semibold text-slate-700">
                        Record Resolution (with optional after-repair photos)
                      </label>
                      <textarea
                        required
                        minLength={3}
                        rows={2}
                        value={resNotes}
                        onChange={(e) => setResNotes(e.target.value)}
                        placeholder="Describe the repair completed..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        onChange={(e) => setResPhotos(Array.from(e.target.files || []).slice(0, 5))}
                        className="block w-full text-xs text-slate-600"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        Mark Resolved
                      </button>
                    </form>
                  )}

                  {r.resolution?.notes && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs space-y-2">
                      <p className="font-bold text-emerald-900">
                        Resolution Notes (by {r.resolution.resolvedByUserId?.name || 'Resolver'} on{' '}
                        {fmtDate(r.resolution.resolvedAt)})
                      </p>
                      <p className="text-emerald-800">{r.resolution.notes}</p>
                      {r.resolution.afterPhotos?.length > 0 && (
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                          {r.resolution.afterPhotos.map((p, i) => (
                            <a
                              key={p.publicId || i}
                              href={p.signedUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="block overflow-hidden rounded border border-emerald-200 aspect-square"
                            >
                              <img src={p.signedUrl} alt={`After ${i + 1}`} className="h-full w-full object-cover" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {!r.linkedTaskId && !['closed', 'rejected'].includes(r.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleCreateTask}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                      >
                        <ClipboardPlus className="h-3.5 w-3.5" />
                        Create Repair Task
                      </button>
                    )}
                    {r.linkedTaskId && (
                      <Link
                        to={isAdmin ? '/admin/tasks' : '/manager/tasks'}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        View Linked Repair Task
                      </Link>
                    )}
                    {r.status === 'resolved' && isAdmin && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleVerifyClose}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Verify &amp; Close (Admin)
                      </button>
                    )}
                    {r.status === 'resolved' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setActionMode('reopen');
                          setActionReason('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reopen
                      </button>
                    )}
                    {['submitted', 'ai_completed', 'ai_failed', 'under_review', 'assigned'].includes(
                      r.status
                    ) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setActionMode('reject');
                          setActionReason('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject Report
                      </button>
                    )}
                  </div>

                  {actionMode && (
                    <form onSubmit={handleReasonAction} className="space-y-2 rounded-lg border border-rose-200 bg-rose-50/50 p-3">
                      <label className="block text-xs font-bold text-rose-900">
                        Reason to {actionMode} (required)
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        value={actionReason}
                        onChange={(e) => setActionReason(e.target.value)}
                        placeholder={`Enter reason to ${actionMode}...`}
                        className="w-full rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={busy}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          Confirm {actionMode === 'reject' ? 'Rejection' : 'Reopen'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActionMode(null)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {r.status === 'rejected' && r.adminReview?.rejectionReason && (
                    <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                      <strong>Rejection Reason:</strong> {r.adminReview.rejectionReason}
                    </p>
                  )}
                </div>

                {/* Report Chat (Stage 4) */}
                <ProblemChatPanel reportId={r.id} />

                {/* Activity Log */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-600">
                    <History className="h-3.5 w-3.5" />
                    Activity Timeline
                  </h3>
                  <div className="mt-2 space-y-1.5 text-xs">
                    {(detail.activityLogs || []).map((l) => (
                      <div key={l.id} className="flex flex-wrap justify-between gap-1 border-b border-slate-200/70 pb-1 last:border-0">
                        <span>
                          <strong>{l.action}</strong> ({l.performedBy?.name || l.performedByRole})
                          {l.reason ? ` — ${l.reason}` : ''}
                        </span>
                        <span className="text-[10px] text-slate-400">{fmtDate(l.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
}

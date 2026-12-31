import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarOff,
  CheckCircle2,
  XCircle,
  Loader2,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';

const STATUS_BADGE = {
  Pending: 'bg-amber-100 text-amber-800',
  Approved: 'bg-emerald-100 text-emerald-800',
  Rejected: 'bg-rose-100 text-rose-700',
  Cancelled: 'bg-slate-100 text-slate-600',
};

export default function LeaveRequestsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'company_admin';
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight') || '';

  const [leaves, setLeaves] = useState([]);
  const [summary, setSummary] = useState(null);
  const [sites, setSites] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [workerFilter, setWorkerFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  // Inline rejection modal/form state
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest('/sites').catch(() => ({ sites: [] })),
      apiRequest('/workers').catch(() => ({ workers: [] })),
    ]).then(([sRes, wRes]) => {
      setSites(sRes.sites || []);
      setWorkers(wRes.workers || []);
    });
  }, []);

  const loadLeaves = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (siteFilter) params.set('siteId', siteFilter);
      if (workerFilter) params.set('workerId', workerFilter);
      if (dateFilter) params.set('date', dateFilter);
      const qs = params.toString() ? `?${params}` : '';
      const res = await apiRequest(`/leaves${qs}`);
      setLeaves(res.leaves || []);
      setSummary(res.summary || null);
    } catch (err) {
      setError(err.message || 'Could not load leave requests.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, siteFilter, workerFilter, dateFilter]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  useEffect(() => {
    if (!highlightId || loading) return;
    const el = document.getElementById(`leave-${highlightId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlightId, loading, leaves]);

  const handleApprove = async (leave) => {
    if (
      !window.confirm(
        `Approve ${leave.worker?.name}'s ${leave.leaveType} leave (${leave.fromDate} to ${leave.toDate})? This decision is final.`
      )
    ) {
      return;
    }
    setBusyId(leave.id);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest(`/leaves/${leave.id}/approve`, {
        method: 'POST',
      });
      setNotice(res.message || 'Leave approved.');
      await loadLeaves();
    } catch (err) {
      setError(err.message || 'Could not approve leave request.');
    } finally {
      setBusyId('');
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest(`/leaves/${rejectTarget.id}/reject`, {
        method: 'POST',
        body: { reason: rejectReason.trim() },
      });
      setRejectTarget(null);
      setRejectReason('');
      setNotice(res.message || 'Leave rejected.');
      await loadLeaves();
    } catch (err) {
      setError(err.message || 'Could not reject leave request.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <AppLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Leave Requests
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isAdmin
                ? 'Review and decide leave requests across all company workers. First decision is final.'
                : 'Review and decide leave requests for workers on your assigned sites. First decision is final.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadLeaves}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {notice && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {summary && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Pending</p>
              <p className="mt-1 text-xl font-bold text-amber-700">{summary.pending}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Approved</p>
              <p className="mt-1 text-xl font-bold text-emerald-700">{summary.approved}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Rejected</p>
              <p className="mt-1 text-xl font-bold text-rose-700">{summary.rejected}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Cancelled</p>
              <p className="mt-1 text-xl font-bold text-slate-600">{summary.cancelled}</p>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
          </select>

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
            value={workerFilter}
            onChange={(e) => setWorkerFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All workers</option>
            {workers.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.workerCode})
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by leave date"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          />
        </div>

        {/* Rejection Reason Inline Form */}
        {rejectTarget && (
          <form
            onSubmit={handleRejectSubmit}
            className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 space-y-3"
          >
            <p className="text-sm font-bold text-rose-900">
              Reject leave for {rejectTarget.worker?.name} ({rejectTarget.fromDate} to{' '}
              {rejectTarget.toDate})
            </p>
            <input
              type="text"
              required
              minLength={3}
              maxLength={400}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Enter required rejection reason..."
              className="w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busyId === rejectTarget.id}
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Confirm Rejection
              </button>
              <button
                type="button"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReason('');
                }}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Worker &amp; Site</th>
                <th className="px-4 py-3">Dates &amp; Type</th>
                <th className="px-4 py-3">Reason</th>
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
              ) : leaves.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                    <CalendarOff className="mx-auto mb-2 h-7 w-7 text-amber-600" />
                    No leave requests match your filters.
                  </td>
                </tr>
              ) : (
                leaves.map((l) => {
                  const isHighlighted = highlightId && String(l.id) === String(highlightId);
                  return (
                    <tr
                      key={l.id}
                      id={`leave-${l.id}`}
                      className={isHighlighted ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {l.worker?.name || 'Worker'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {l.worker?.workerCode} · {l.site?.name || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-semibold text-slate-800">
                          {l.fromDate === l.toDate
                            ? l.fromDate
                            : `${l.fromDate} → ${l.toDate}`}
                        </p>
                        <p className="text-slate-500">
                          {l.leaveType} · {l.totalDays} day{l.totalDays > 1 ? 's' : ''}
                        </p>
                      </td>
                      <td className="max-w-xs px-4 py-3 text-xs text-slate-700">
                        <p>{l.reason}</p>
                        {l.status === 'Rejected' && l.rejectionReason && (
                          <p className="mt-1 text-rose-700">
                            <strong>Rejected:</strong> {l.rejectionReason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            STATUS_BADGE[l.status] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {l.status}
                        </span>
                        {l.decidedBy && (
                          <p className="mt-1 text-[10px] text-slate-400">
                            By {l.decidedBy.name}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {l.status === 'Pending' ? (
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === l.id}
                              onClick={() => handleApprove(l)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyId === l.id}
                              onClick={() => {
                                setRejectTarget(l);
                                setRejectReason('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs italic text-slate-400">Final</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  );
}

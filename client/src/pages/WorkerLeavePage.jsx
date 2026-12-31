import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarOff,
  Loader2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Send,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { apiRequest } from '@/lib/api';

const LEAVE_TYPES = ['Sick', 'Personal', 'Emergency', 'Other'];

const STATUS_BADGE = {
  Pending: 'bg-amber-100 text-amber-800',
  Approved: 'bg-emerald-100 text-emerald-800',
  Rejected: 'bg-rose-100 text-rose-700',
  Cancelled: 'bg-slate-100 text-slate-600',
};

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export default function WorkerLeavePage() {
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight') || '';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notLinked, setNotLinked] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState('');

  const today = getTodayIST();
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [leaveType, setLeaveType] = useState('Sick');
  const [reason, setReason] = useState('');

  const loadLeaves = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotLinked(false);
    try {
      const res = await apiRequest('/leaves/my');
      setData(res);
    } catch (err) {
      if (err.status === 404) setNotLinked(true);
      else setError(err.message || 'Could not load leave requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  useEffect(() => {
    if (!highlightId || loading) return;
    const el = document.getElementById(`leave-${highlightId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlightId, loading, data]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/leaves', {
        method: 'POST',
        body: {
          fromDate,
          toDate,
          leaveType,
          reason: reason.trim(),
        },
      });
      setNotice(res.message || 'Leave request submitted.');
      setReason('');
      await loadLeaves();
    } catch (err) {
      setError(err.message || 'Could not submit leave request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id) => {
    if (!window.confirm('Cancel this pending leave request?')) return;
    setError('');
    setNotice('');
    setBusyId(id);
    try {
      const res = await apiRequest(`/leaves/${id}/cancel`, { method: 'POST' });
      setNotice(res.message || 'Leave request cancelled.');
      await loadLeaves();
    } catch (err) {
      setError(err.message || 'Could not cancel leave request.');
    } finally {
      setBusyId('');
    }
  };

  const leaves = data?.leaves || [];
  const summary = data?.summary;

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Leave Requests
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Apply for leave and track approval status. Approved leave is unpaid and marked as Leave in attendance.
            </p>
          </div>
          <button
            type="button"
            onClick={loadLeaves}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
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

        {loading && !data ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading your leave requests...
          </div>
        ) : notLinked ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-amber-700" />
            <h2 className="mt-3 text-base font-bold text-slate-900">
              No worker profile linked yet
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Ask your Company Admin to link your login account to your worker profile before applying for leave.
            </p>
          </div>
        ) : (
          <>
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

            {/* Apply Leave Form */}
            <form
              onSubmit={handleSubmit}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center gap-2">
                <CalendarOff className="h-5 w-5 text-amber-600" />
                <h2 className="text-base font-bold text-slate-900">Apply for Leave</h2>
              </div>
              <p className="text-xs text-slate-500">
                No past dates allowed, except <strong>Sick</strong> and <strong>Emergency</strong> leave up to 3 days back.
              </p>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    From Date
                  </label>
                  <input
                    type="date"
                    required
                    value={fromDate}
                    onChange={(e) => {
                      setFromDate(e.target.value);
                      if (toDate < e.target.value) setToDate(e.target.value);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    To Date
                  </label>
                  <input
                    type="date"
                    required
                    min={fromDate}
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Leave Type
                  </label>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {LEAVE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Reason
                </label>
                <textarea
                  required
                  minLength={3}
                  maxLength={500}
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Briefly explain the reason for leave..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Submit Leave Request
              </button>
            </form>

            {/* Own Leave Requests History */}
            <div className="space-y-3">
              <h2 className="text-base font-bold text-slate-900">
                My Leave History ({leaves.length})
              </h2>
              {leaves.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">
                  You haven&apos;t submitted any leave requests yet.
                </div>
              ) : (
                leaves.map((l) => {
                  const isHighlighted = highlightId && String(l.id) === String(highlightId);
                  return (
                    <div
                      key={l.id}
                      id={`leave-${l.id}`}
                      className={`rounded-xl border bg-white p-4 shadow-sm transition ${
                        isHighlighted
                          ? 'border-amber-500 ring-2 ring-amber-400/40'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                STATUS_BADGE[l.status] || 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {l.status}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                              {l.leaveType}
                            </span>
                            <span className="text-xs font-semibold text-slate-700">
                              {l.fromDate === l.toDate
                                ? l.fromDate
                                : `${l.fromDate} → ${l.toDate}`}{' '}
                              ({l.totalDays} day{l.totalDays > 1 ? 's' : ''})
                            </span>
                          </div>
                          <p className="mt-2 text-sm text-slate-700">{l.reason}</p>
                          {l.status === 'Rejected' && l.rejectionReason && (
                            <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700">
                              <strong>Rejection reason:</strong> {l.rejectionReason}
                            </p>
                          )}
                          {l.decidedBy && (
                            <p className="mt-1.5 text-[11px] text-slate-400">
                              Decided by {l.decidedBy.name}
                            </p>
                          )}
                        </div>

                        {l.status === 'Pending' && (
                          <button
                            type="button"
                            disabled={busyId === l.id}
                            onClick={() => handleCancel(l.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}

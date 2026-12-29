import { useCallback, useEffect, useState } from 'react';
import {
  Search,
  RefreshCw,
  Loader2,
  CheckCircle2,
  XCircle,
  Banknote,
  History,
  X,
  AlertTriangle,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { AdvanceStatusBadge } from '@/pages/WorkerAdvancesPage';
import { apiRequest } from '@/lib/api';

function money(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(val || 0));
}

function fmtDate(val) {
  if (!val) return '—';
  return new Date(val).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function todayInput() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export default function AdminAdvancesPage() {
  const [advances, setAdvances] = useState([]);
  const [totals, setTotals] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Approve modal
  const [approveTarget, setApproveTarget] = useState(null);
  const [approveAmount, setApproveAmount] = useState('');
  const [allowOverride, setAllowOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');

  // Reject modal
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Pay modal
  const [payTarget, setPayTarget] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayInput());
  const [payMethod, setPayMethod] = useState('Cash');
  const [payRef, setPayRef] = useState('');

  // Audit modal
  const [auditTarget, setAuditTarget] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiRequest('/projects')
      .then((d) => setProjects(d.projects || []))
      .catch(() => {});
  }, []);

  const loadAdvances = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (projectFilter) params.set('projectId', projectFilter);
      if (monthFilter) params.set('salaryMonth', monthFilter);
      if (statusFilter) params.set('status', statusFilter);
      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest(`/advances${query}`);
      setAdvances(data.advances || []);
      setTotals(data.totals || null);
    } catch (err) {
      setError(err.message || 'Could not load advance requests.');
    } finally {
      setLoading(false);
    }
  }, [search, projectFilter, monthFilter, statusFilter]);

  useEffect(() => {
    loadAdvances();
  }, [loadAdvances]);

  const handleApprove = async (e) => {
    e.preventDefault();
    if (!approveTarget) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/advances/${approveTarget.id}/approve`, {
        method: 'POST',
        body: {
          amountApproved: Number(approveAmount),
          allowOverride,
          overrideReason: allowOverride ? overrideReason.trim() : '',
        },
      });
      setApproveTarget(null);
      setNotice(data.message);
      await loadAdvances();
    } catch (err) {
      setError(err.message || 'Could not approve advance.');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/advances/${rejectTarget.id}/reject`, {
        method: 'POST',
        body: { rejectionReason: rejectionReason.trim() },
      });
      setRejectTarget(null);
      setRejectionReason('');
      setNotice(data.message);
      await loadAdvances();
    } catch (err) {
      setError(err.message || 'Could not reject advance.');
    } finally {
      setBusy(false);
    }
  };

  const handlePay = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/advances/${payTarget.id}/pay`, {
        method: 'POST',
        body: {
          amountPaid: Number(payAmount),
          paymentDate: payDate,
          paymentMethod: payMethod,
          transactionReference: payRef.trim(),
        },
      });
      setPayTarget(null);
      setPayRef('');
      setNotice(data.message);
      await loadAdvances();
    } catch (err) {
      setError(err.message || 'Could not record advance payment.');
    } finally {
      setBusy(false);
    }
  };

  const openAudit = async (adv) => {
    setAuditTarget(adv);
    setAuditLogs([]);
    setAuditLoading(true);
    try {
      const data = await apiRequest(`/advances/${adv.id}/audit-logs`);
      setAuditLogs(data.logs || []);
    } catch (err) {
      setError(err.message || 'Could not load audit logs.');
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
              Advance Management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Review worker salary advance requests, approve or reject with balance checks, and record actual payouts. Only <strong>PAID</strong> advances deduct from payroll.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAdvances}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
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

        {totals && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Total Requested</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{money(totals.totalRequested)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Pending Review</p>
              <p className="mt-1 text-lg font-bold text-amber-700">{money(totals.totalPending)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Approved (Unpaid)</p>
              <p className="mt-1 text-lg font-bold text-sky-700">{money(totals.totalApproved)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Total Paid</p>
              <p className="mt-1 text-lg font-bold text-emerald-700">{money(totals.totalPaid)}</p>
            </div>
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
              placeholder="Search worker name or code..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved (unpaid)</option>
            <option value="PAID">Paid</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Worker &amp; Project</th>
                <th className="px-4 py-3">Month / Date</th>
                <th className="px-4 py-3">Requested</th>
                <th className="px-4 py-3">Approved / Paid</th>
                <th className="px-4 py-3">Available Bal.</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-600" />
                  </td>
                </tr>
              ) : advances.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    No advance requests match your filters.
                  </td>
                </tr>
              ) : (
                advances.map((adv) => (
                  <tr key={adv.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {adv.worker?.name || '—'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {adv.worker?.workerCode} · {adv.project?.name || 'No project'}
                      </p>
                      {adv.reason && (
                        <p className="mt-0.5 text-xs italic text-slate-400">“{adv.reason}”</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{adv.salaryMonth}</p>
                      <p className="text-xs text-slate-500">{fmtDate(adv.requestDate)}</p>
                      {adv.carriedForwardFromMonth && (
                        <span className="mt-1 inline-flex rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
                          Carried from {adv.carriedForwardFromMonth}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {money(adv.amountRequested)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs text-slate-600">
                        Appr: {adv.amountApproved !== null ? money(adv.amountApproved) : '—'}
                      </p>
                      <p className="text-xs font-semibold text-emerald-700">
                        Paid: {adv.status === 'PAID' ? money(adv.amountPaid) : '—'}
                      </p>
                      {adv.status === 'PAID' && (
                        <p className="text-[11px] text-slate-400">
                          {adv.paymentMethod} · {fmtDate(adv.paymentDate)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {adv.balance ? money(adv.balance.availableBalance) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="space-y-1">
                        <AdvanceStatusBadge status={adv.status} />
                        {adv.overrideApproved && (
                          <p className="text-[10px] font-medium text-orange-700">Override used</p>
                        )}
                        {adv.paidAfterPayrollApproval && (
                          <p className="text-[10px] font-medium text-rose-700">Paid post-approval</p>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {adv.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setApproveTarget(adv);
                                setApproveAmount(adv.amountRequested);
                                setAllowOverride(false);
                                setOverrideReason('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectTarget(adv);
                                setRejectionReason('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                        {adv.status === 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayTarget(adv);
                              setPayAmount(adv.amountApproved ?? adv.amountRequested);
                              setPayDate(todayInput());
                              setPayMethod('Cash');
                              setPayRef('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                          >
                            <Banknote className="h-3.5 w-3.5" />
                            Record Payment
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openAudit(adv)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <History className="h-3.5 w-3.5" />
                          Log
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

      {/* Approve Modal */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Approve Advance</h2>
              <button type="button" onClick={() => setApproveTarget(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {approveTarget.worker?.name} · {approveTarget.salaryMonth} · Available balance:{' '}
              <strong>{money(approveTarget.balance?.availableBalance)}</strong>
            </p>
            <form onSubmit={handleApprove} className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">Approved amount (INR)</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={approveAmount}
                  onChange={(e) => setApproveAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {Number(approveAmount) > (approveTarget.balance?.availableBalance ?? 0) && (
                <div className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs text-orange-900 space-y-2">
                  <p className="flex items-center gap-1 font-semibold">
                    <AlertTriangle className="h-4 w-4 text-orange-600" />
                    Exceeds available earned balance
                  </p>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowOverride}
                      onChange={(e) => setAllowOverride(e.target.checked)}
                    />
                    Authorize admin exception override
                  </label>
                  {allowOverride && (
                    <textarea
                      required
                      minLength={3}
                      rows={2}
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Override reason (required for audit log)"
                      className="w-full rounded border border-orange-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setApproveTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
                  {busy ? 'Approving...' : 'Confirm Approve'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Reject Advance</h2>
              <button type="button" onClick={() => setRejectTarget(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleReject} className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">Rejection reason (required)</label>
                <textarea
                  required
                  minLength={3}
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Explain why this request was rejected"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRejectTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60">
                  Reject Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Record Advance Payment</h2>
              <button type="button" onClick={() => setPayTarget(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {payTarget.worker?.name} · Approved: <strong>{money(payTarget.amountApproved ?? payTarget.amountRequested)}</strong>
            </p>
            <form onSubmit={handlePay} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Actual paid (INR)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Payment date</label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Payment method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Transaction reference <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UPI / UTR / receipt number"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60">
                  Mark as PAID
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
              <h2 className="text-lg font-bold text-slate-900">Advance Audit Log</h2>
              <button type="button" onClick={() => setAuditTarget(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
              {auditLoading ? (
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-600" />
              ) : auditLogs.length === 0 ? (
                <p className="text-sm text-slate-500">No audit entries.</p>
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

import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  Lock,
  Download,
  Plus,
  Trash2,
  AlertTriangle,
  History,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { apiRequest } from '@/lib/api';
import { downloadSalarySlipPdf } from '@/lib/salarySlipPdf';

function money(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(val || 0));
}

const CAT_BADGE = {
  present: ['Present', 'bg-emerald-100 text-emerald-800'],
  half_day: ['Half Day', 'bg-amber-100 text-amber-800'],
  absent: ['Absent', 'bg-rose-100 text-rose-700'],
  unmarked: ['Unmarked', 'bg-orange-100 text-orange-800'],
  weekly_off: ['Weekly Off', 'bg-slate-100 text-slate-600'],
  holiday: ['Holiday', 'bg-sky-100 text-sky-700'],
  not_joined: ['Not Joined', 'bg-slate-100 text-slate-400'],
};

export default function AdminPayrollDetailPage() {
  const { id } = useParams();
  const [payroll, setPayroll] = useState(null);
  const [company, setCompany] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Adjustment form
  const [adjType, setAdjType] = useState('bonus');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');

  // Paid leave form
  const [leaveDays, setLeaveDays] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  // Reopen modal
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [pRes, lRes] = await Promise.all([
        apiRequest(`/payrolls/${id}`),
        apiRequest(`/payrolls/${id}/audit-logs`),
      ]);
      setPayroll(pRes.payroll);
      setCompany(pRes.company);
      setLogs(lRes.logs || []);
      setLeaveDays(pRes.payroll.paidLeaveDays ?? 0);
    } catch (err) {
      setError(err.message || 'Could not load payroll record.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRecalculate = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/payrolls/${id}/recalculate`, { method: 'POST' });
      setNotice(data.message);
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not recalculate payroll.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddAdjustment = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/payrolls/${id}/adjustments`, {
        method: 'POST',
        body: { type: adjType, amount: Number(adjAmount), reason: adjReason.trim() },
      });
      setNotice(data.message);
      setAdjAmount('');
      setAdjReason('');
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not add adjustment.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveAdjustment = async (adjId) => {
    if (!window.confirm('Remove this adjustment entry?')) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/payrolls/${id}/adjustments/${adjId}`, {
        method: 'DELETE',
      });
      setNotice(data.message);
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not remove adjustment.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateLeave = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/payrolls/${id}/paid-leave`, {
        method: 'PATCH',
        body: { paidLeaveDays: Number(leaveDays), reason: leaveReason.trim() },
      });
      setNotice(data.message);
      setLeaveReason('');
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not update paid leave.');
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async () => {
    if (!payroll) return;
    const unmarked = payroll.warnings?.unmarkedDates?.length || 0;
    const missingOut = payroll.warnings?.missingCheckOutDates?.length || 0;
    const hasWarnings = unmarked > 0 || missingOut > 0;

    const msg = hasWarnings
      ? `Warnings found: ${unmarked} unmarked day(s) and ${missingOut} missing check-out(s).\n\nApprove and LOCK payroll anyway? Once approved, it cannot be edited unless reopened.`
      : 'Approve and LOCK this payroll record? It will immediately become visible to the worker.';

    if (!window.confirm(msg)) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/payrolls/${id}/approve`, {
        method: 'POST',
        body: { acknowledgeWarnings: hasWarnings },
      });
      setNotice(data.message);
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not approve payroll.');
    } finally {
      setBusy(false);
    }
  };

  const handleReopen = async (e) => {
    e.preventDefault();
    if (reopenReason.trim().length < 3) {
      setError('Please enter a reason (at least 3 characters) to reopen.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/payrolls/${id}/reopen`, {
        method: 'POST',
        body: { reason: reopenReason.trim() },
      });
      setShowReopenModal(false);
      setReopenReason('');
      setNotice(data.message);
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not reopen payroll.');
    } finally {
      setBusy(false);
    }
  };

  const isLocked = payroll?.status === 'approved';
  const unmarkedDates = payroll?.warnings?.unmarkedDates || [];
  const missingOutDates = payroll?.warnings?.missingCheckOutDates || [];

  return (
    <AppLayout>
      <div className="space-y-6">
        <Link
          to="/admin/payroll"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-amber-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to payroll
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
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading payroll breakdown...
          </div>
        ) : !payroll ? (
          <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Payroll record not found.
          </p>
        ) : (
          <>
            {/* Header card */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      {payroll.workerSnapshot?.workerCode} · {payroll.month}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                        isLocked
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {isLocked && <Lock className="h-3 w-3" />}
                      {payroll.status}
                    </span>
                    {payroll.isProvisional && (
                      <span className="inline-flex rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
                        Provisional
                      </span>
                    )}
                    {payroll.needsRecalculation && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-semibold text-orange-800">
                        <RefreshCw className="h-3 w-3" />
                        Needs Recalculation
                      </span>
                    )}
                  </div>
                  <h1 className="mt-1 text-2xl font-bold text-slate-900">
                    {payroll.workerSnapshot?.name}
                  </h1>
                  <p className="text-sm text-slate-600">
                    {payroll.workerSnapshot?.designation} · {payroll.workerSnapshot?.siteName}
                    {payroll.workerSnapshot?.projectName
                      ? ` (${payroll.workerSnapshot.projectName})`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {!isLocked ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleRecalculate}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-60 ${
                          payroll.needsRecalculation
                            ? 'border-orange-500 bg-orange-50 text-orange-800 hover:bg-orange-100'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <RefreshCw className="h-4 w-4" />
                        Recalculate
                      </button>
                      <button
                        type="button"
                        disabled={busy || !payroll.monthEnded}
                        onClick={handleApprove}
                        title={
                          payroll.monthEnded
                            ? 'Approve and lock this payroll'
                            : 'Cannot approve until the payroll month has ended (Asia/Kolkata)'
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Approve &amp; Lock
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setReopenReason('');
                        setShowReopenModal(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Reopen to Draft
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => downloadSalarySlipPdf({ payroll, company })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
                  >
                    <Download className="h-4 w-4" />
                    Download PDF Slip
                  </button>
                </div>
              </div>

              {payroll.isProvisional && (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <strong>Provisional Draft:</strong> Month <strong>{payroll.month}</strong> has not ended yet in <strong>Asia/Kolkata</strong>. Approval stays blocked until the month ends.
                  </span>
                </div>
              )}

              {payroll.needsRecalculation && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-xs text-orange-900">
                  <div className="flex items-start gap-2">
                    <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                    <span>
                      <strong>Attendance changed!</strong> One or more attendance entries for this month were updated after this draft was calculated. Recalculate before approving.
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRecalculate}
                    className="rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
                  >
                    Recalculate now
                  </button>
                </div>
              )}

              {(unmarkedDates.length > 0 || missingOutDates.length > 0) && !isLocked && (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-xs text-orange-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">Warnings before approval:</p>
                    {unmarkedDates.length > 0 && (
                      <p>
                        Unmarked working day(s) ({unmarkedDates.length}):{' '}
                        {unmarkedDates.slice(0, 8).join(', ')}
                        {unmarkedDates.length > 8 ? '…' : ''}
                      </p>
                    )}
                    {missingOutDates.length > 0 && (
                      <p>
                        Missing check-out ({missingOutDates.length}):{' '}
                        {missingOutDates.join(', ')}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-5">
                <div>
                  <p className="text-xs text-slate-500">Gross Earned Salary</p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900">
                    {money(payroll.grossPay)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Bonus</p>
                  <p className="mt-0.5 text-lg font-bold text-emerald-700">
                    +{money(payroll.bonusTotal)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Other Deductions</p>
                  <p className="mt-0.5 text-lg font-bold text-rose-600">
                    -{money(payroll.deductionTotal)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Advance Deduction</p>
                  <p className="mt-0.5 text-lg font-bold text-orange-700">
                    -{money(payroll.totalAdvancePaid || 0)}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <p className="text-xs text-slate-500">Final Payable Salary</p>
                  <p className="mt-0.5 text-xl font-bold text-amber-700">
                    {money(payroll.finalPayableSalary ?? payroll.netPay)}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 sm:grid-cols-4">
                <span>Present: <strong>{payroll.presentDays}</strong></span>
                <span>Half Days: <strong>{payroll.halfDays}</strong></span>
                <span>Paid Leave: <strong>{payroll.paidLeaveDays}</strong></span>
                <span>Payable Days: <strong>{payroll.payableDays}</strong></span>
                <span>Working Days (Month): <strong>{payroll.workingDaysInMonth}</strong></span>
                <span>Weekly Off / Holidays: <strong>{payroll.weeklyOffCount} / {payroll.holidayCount}</strong></span>
                <span>Absent / Unmarked: <strong>{payroll.absentDays} / {payroll.unmarkedDays}</strong></span>
                <span>Not Joined Days: <strong>{payroll.notJoinedDays}</strong></span>
              </div>

              {(payroll.ratesUsed || []).length > 0 && (
                <div className="mt-3 text-xs text-slate-600">
                  <strong>Rate(s) used:</strong>{' '}
                  {payroll.ratesUsed
                    .map(
                      (r) =>
                        `${money(r.amount)} (${r.workerType}, effective ${r.effectiveFrom})`
                    )
                    .join(' · ')}
                </div>
              )}
            </div>

            {/* Adjustments & Paid Leave */}
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">
                  Bonuses &amp; Deductions
                </h2>
                <div className="mt-3 space-y-2">
                  {(payroll.adjustments || []).length === 0 ? (
                    <p className="text-xs text-slate-500">No bonuses or deductions added.</p>
                  ) : (
                    payroll.adjustments.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                      >
                        <div>
                          <span
                            className={`mr-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              a.type === 'bonus'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {a.type}
                          </span>
                          <span className="font-medium text-slate-900">{a.reason}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {a.type === 'bonus' ? '+' : '-'}
                            {money(a.amount)}
                          </span>
                          {!isLocked && (
                            <button
                              type="button"
                              onClick={() => handleRemoveAdjustment(a.id)}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {!isLocked && (
                  <form onSubmit={handleAddAdjustment} className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={adjType}
                        onChange={(e) => setAdjType(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="bonus">Bonus (+)</option>
                        <option value="deduction">Deduction (-)</option>
                      </select>
                      <input
                        type="number"
                        required
                        min="0.01"
                        step="any"
                        placeholder="Amount (INR)"
                        value={adjAmount}
                        onChange={(e) => setAdjAmount(e.target.value)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      minLength={3}
                      placeholder="Reason (required, e.g. Festival bonus)"
                      value={adjReason}
                      onChange={(e) => setAdjReason(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add entry
                    </button>
                  </form>
                )}
              </div>

              {payroll.wageTypeSnapshot === 'monthly' && !isLocked && (
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-base font-bold text-slate-900">
                    Paid Leave Override (Monthly Worker)
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Applied leave is automatically capped at unpaid eligible working days after joining.
                  </p>
                  <form onSubmit={handleUpdateLeave} className="mt-4 space-y-3">
                    <input
                      type="number"
                      min="0"
                      max="31"
                      step="0.5"
                      required
                      value={leaveDays}
                      onChange={(e) => setLeaveDays(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      required
                      minLength={3}
                      placeholder="Reason (required)"
                      value={leaveReason}
                      onChange={(e) => setLeaveReason(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg border border-amber-600 px-3.5 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-50 disabled:opacity-60"
                    >
                      Update paid leave &amp; recalculate
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* Advance Payment Details */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
                <h2 className="text-base font-bold text-slate-900">
                  Advance Payment Details
                </h2>
                <span className="text-xs font-semibold text-orange-700">
                  Total Advance Deducted: {money(payroll.totalAdvancePaid || 0)}
                </span>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Request ID</th>
                    <th className="px-4 py-2.5">Request Date</th>
                    <th className="px-4 py-2.5">Requested</th>
                    <th className="px-4 py-2.5">Approved</th>
                    <th className="px-4 py-2.5">Actual Paid</th>
                    <th className="px-4 py-2.5">Payment Date</th>
                    <th className="px-4 py-2.5">Method</th>
                    <th className="px-4 py-2.5">Reference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(payroll.advanceDeductionDetails || []).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                        No PAID advances deducted in this payroll. (Pending, rejected, and approved-but-unpaid advances are never deducted.)
                      </td>
                    </tr>
                  ) : (
                    payroll.advanceDeductionDetails.map((a, idx) => (
                      <tr key={a.advanceId || idx}>
                        <td className="px-4 py-2 font-mono text-[11px] text-slate-500">
                          {String(a.advanceId).slice(-8)}
                        </td>
                        <td className="px-4 py-2 text-slate-700">
                          {a.requestDate ? new Date(a.requestDate).toLocaleDateString('en-IN') : '—'}
                        </td>
                        <td className="px-4 py-2 text-slate-700">{money(a.amountRequested)}</td>
                        <td className="px-4 py-2 text-slate-700">{money(a.amountApproved)}</td>
                        <td className="px-4 py-2 font-semibold text-orange-700">
                          -{money(a.amountPaid)}
                        </td>
                        <td className="px-4 py-2 text-slate-700">
                          {a.paymentDate ? new Date(a.paymentDate).toLocaleDateString('en-IN') : '—'}
                        </td>
                        <td className="px-4 py-2 text-slate-700">{a.paymentMethod || '—'}</td>
                        <td className="px-4 py-2 text-slate-500">{a.transactionReference || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Day-wise Breakdown */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="text-base font-bold text-slate-900">
                  Day-Wise Breakdown ({payroll.month})
                </h2>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Rate Used</th>
                    <th className="px-4 py-2.5">Per-Day</th>
                    <th className="px-4 py-2.5">Payable</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(payroll.dailyBreakdown || []).map((row) => {
                    const [label, cls] = CAT_BADGE[row.category] || [row.category, 'bg-slate-100 text-slate-700'];
                    return (
                      <tr key={row.date} className={row.category === 'not_joined' ? 'opacity-50' : ''}>
                        <td className="px-4 py-2 font-medium text-slate-900">
                          {row.date}
                          {row.missingCheckOut && (
                            <span className="ml-1.5 rounded bg-orange-100 px-1 py-0.5 text-[10px] text-orange-800">
                              No checkout
                            </span>
                          )}
                          {row.isLate && (
                            <span className="ml-1.5 rounded bg-amber-100 px-1 py-0.5 text-[10px] text-amber-800">
                              Late
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>
                            {label}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-slate-600">
                          {money(row.rateAmount)} ({row.workerType})
                        </td>
                        <td className="px-4 py-2 text-slate-600">{money(row.perDayRate)}</td>
                        <td className="px-4 py-2 text-slate-700">{row.payableUnits}</td>
                        <td className="px-4 py-2 text-right font-semibold text-slate-900">
                          {money(row.amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Audit Log */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <History className="h-5 w-5 text-amber-600" />
                <h2 className="text-base font-bold text-slate-900">Audit Log</h2>
              </div>
              <div className="mt-3 space-y-2">
                {logs.length === 0 ? (
                  <p className="text-xs text-slate-500">No audit entries yet.</p>
                ) : (
                  logs.map((l) => (
                    <div key={l.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div className="flex flex-wrap justify-between gap-1">
                        <strong className="text-slate-900">{l.action}</strong>
                        <span className="text-slate-500">
                          {new Date(l.createdAt).toLocaleString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                          })}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-700">
                        By {l.performedBy?.name || 'Admin'} — <em>{l.reason}</em>
                      </p>
                      <p className="mt-1 text-slate-500">
                        Net Pay: {l.oldValue ? money(l.oldValue.netPay) : '—'} →{' '}
                        <strong className="text-slate-900">{money(l.newValue?.netPay)}</strong>
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
      {showReopenModal && payroll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Reopen Approved Payroll
                </h2>
                <p className="text-xs text-slate-500">
                  {payroll.workerSnapshot?.name} · {payroll.month}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReopenModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              This will move the payroll back to <strong>Draft</strong>, hide it from the worker until re-approved, and save your reason in the Audit Log.
            </p>
            <form onSubmit={handleReopen} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Reason for reopening (required)
                </label>
                <textarea
                  required
                  minLength={3}
                  rows={3}
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="e.g. Missed attendance correction for 14 Dec"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowReopenModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Reopen to Draft
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

import { useCallback, useEffect, useState } from 'react';
import {
  Wallet,
  Send,
  Loader2,
  RefreshCw,
  Download,
  AlertCircle,
  Clock,
  CheckCircle2,
  XCircle,
  Banknote,
  Receipt,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { downloadSalarySlipPdf } from '@/lib/salarySlipPdf';
import { downloadPaymentReceiptPdf } from '@/lib/paymentReceiptPdf';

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

export function AdvanceStatusBadge({ status }) {
  const styles = {
    PENDING: 'bg-amber-100 text-amber-800',
    APPROVED: 'bg-sky-100 text-sky-800',
    REJECTED: 'bg-rose-100 text-rose-700',
    PAID: 'bg-emerald-100 text-emerald-800',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        styles[status] || 'bg-slate-100 text-slate-700'
      }`}
    >
      {status === 'PENDING' && <Clock className="h-3 w-3" />}
      {status === 'APPROVED' && <CheckCircle2 className="h-3 w-3" />}
      {status === 'REJECTED' && <XCircle className="h-3 w-3" />}
      {status === 'PAID' && <Banknote className="h-3 w-3" />}
      {status}
    </span>
  );
}

export default function WorkerAdvancesPage() {
  const { company } = useAuth();
  const [data, setData] = useState(null);
  const [salaryPayments, setSalaryPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notLinked, setNotLinked] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotLinked(false);
    try {
      const [res, payRes] = await Promise.all([
        apiRequest('/advances/my'),
        apiRequest('/payments/my').catch(() => ({ payments: [] })),
      ]);
      setData(res);
      setSalaryPayments(payRes.payments || []);
    } catch (err) {
      if (err.status === 404) setNotLinked(true);
      else setError(err.message || 'Could not load salary and advance information.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRequest = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/advances/request', {
        method: 'POST',
        body: {
          amountRequested: Number(amount),
          reason: reason.trim(),
        },
      });
      setNotice(res.message);
      setAmount('');
      setReason('');
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not submit advance request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadSlip = async (slipId) => {
    try {
      const res = await apiRequest(`/payrolls/${slipId}`);
      downloadSalarySlipPdf({ payroll: res.payroll, company: res.company || company });
    } catch (err) {
      setError(err.message || 'Could not download salary slip.');
    }
  };

  const balance = data?.balance;

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Salary &amp; Advance
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Track your current month&apos;s earned salary, request an advance, and download approved salary slips.
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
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

        {loading && !data ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading salary &amp; advance summary...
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
        ) : !data ? null : (
          <>
            {/* KPI summary cards */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs text-slate-500">Earned Salary ({data.selectedMonth})</p>
                <p className="mt-1 text-lg font-bold text-slate-900">{money(balance?.earnedSalary)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs text-slate-500">Total Requested</p>
                <p className="mt-1 text-lg font-bold text-slate-700">{money(balance?.totalRequested)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs text-slate-500">Approved (Unpaid)</p>
                <p className="mt-1 text-lg font-bold text-sky-700">{money(balance?.totalApprovedReserved)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs text-slate-500">Total Paid</p>
                <p className="mt-1 text-lg font-bold text-emerald-700">{money(balance?.totalPaid)}</p>
              </div>
              <div className="col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm lg:col-span-1">
                <p className="text-xs font-medium text-amber-800">Remaining Balance</p>
                <p className="mt-1 text-lg font-bold text-amber-900">
                  {money(balance?.remainingSalaryBalance)}
                </p>
                <p className="mt-0.5 text-[11px] text-amber-700">
                  Available to request: {money(balance?.availableBalance)}
                </p>
              </div>
            </div>

            {/* Request form + Pending requests */}
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2">
                  <Wallet className="h-5 w-5 text-amber-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Request Advance
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Salary Month: <strong>{data.currentMonth}</strong> (auto-selected) · Request Date: <strong>Today (IST)</strong>
                </p>

                <form onSubmit={handleRequest} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Advance amount (INR)
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="any"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="e.g. 2000"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Available to request right now: <strong>{money(balance?.availableBalance)}</strong>
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Reason{' '}
                      <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="e.g. Medical expense or family need"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || (balance?.availableBalance ?? 0) <= 0}
                    className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Request Advance
                  </button>
                </form>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">
                  Pending Advance Requests
                </h2>
                <div className="mt-3 space-y-2.5">
                  {data.pendingRequests.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">
                      No pending advance requests for {data.selectedMonth}.
                    </p>
                  ) : (
                    data.pendingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">
                            {money(req.amountRequested)}
                          </span>
                          <AdvanceStatusBadge status={req.status} />
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          Requested: {fmtDate(req.requestDate)} · Month: {req.salaryMonth}
                        </p>
                        {req.reason && (
                          <p className="mt-1 text-xs text-slate-700">“{req.reason}”</p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Advance payment history */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="text-base font-bold text-slate-900">
                  Advance Payment History
                </h2>
              </div>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date / Month</th>
                    <th className="px-4 py-3">Requested</th>
                    <th className="px-4 py-3">Approved</th>
                    <th className="px-4 py-3">Paid</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.history.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        No advance history yet.
                      </td>
                    </tr>
                  ) : (
                    data.history.map((adv) => (
                      <tr key={adv.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{fmtDate(adv.requestDate)}</p>
                          <p className="text-xs text-slate-500">{adv.salaryMonth}</p>
                          {adv.carriedForwardFromMonth && (
                            <span className="mt-0.5 inline-flex rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
                              Carried from {adv.carriedForwardFromMonth}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-800">{money(adv.amountRequested)}</td>
                        <td className="px-4 py-3 text-slate-700">
                          {adv.amountApproved !== null ? money(adv.amountApproved) : '—'}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-700">
                          {adv.status === 'PAID' ? money(adv.amountPaid) : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <AdvanceStatusBadge status={adv.status} />
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {adv.status === 'REJECTED' && (
                            <span className="text-rose-700">
                              Reason: {adv.rejectionReason}
                            </span>
                          )}
                          {adv.status === 'PAID' && (
                            <span>
                              {adv.paymentMethod} · {fmtDate(adv.paymentDate)}
                              {adv.transactionReference ? ` · Ref: ${adv.transactionReference}` : ''}
                            </span>
                          )}
                          {adv.status === 'APPROVED' && 'Approved — awaiting payout'}
                          {adv.status === 'PENDING' && (adv.reason || 'Awaiting admin review')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Approved Salary History */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="text-base font-bold text-slate-900">
                  My Approved Salary History
                </h2>
              </div>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-4 py-3">Gross</th>
                    <th className="px-4 py-3">Bonus</th>
                    <th className="px-4 py-3">Other Ded.</th>
                    <th className="px-4 py-3">Advance Ded.</th>
                    <th className="px-4 py-3">Final Payable</th>
                    <th className="px-4 py-3">Payment Status</th>
                    <th className="px-4 py-3 text-right">Slip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.approvedSlips.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                        No approved salary slips yet.
                      </td>
                    </tr>
                  ) : (
                    data.approvedSlips.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3 font-medium text-slate-900">{s.month}</td>
                        <td className="px-4 py-3">{money(s.grossPay)}</td>
                        <td className="px-4 py-3 text-emerald-700">+{money(s.bonusTotal)}</td>
                        <td className="px-4 py-3 text-rose-600">-{money(s.deductionTotal)}</td>
                        <td className="px-4 py-3 text-orange-700">
                          -{money(s.totalAdvancePaid)}
                          {(s.advanceExcessCarryForward || 0) > 0 && (
                            <p className="text-[10px] text-indigo-700">
                              Carry fwd: {money(s.advanceExcessCarryForward)}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {money(s.finalPayableSalary)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              s.paymentStatus === 'paid'
                                ? 'bg-emerald-100 text-emerald-800'
                                : s.paymentStatus === 'partly_paid'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {s.paymentStatus === 'paid'
                              ? 'Paid'
                              : s.paymentStatus === 'partly_paid'
                              ? 'Partly Paid'
                              : 'Unpaid'}
                          </span>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Paid: {money(s.amountPaid || 0)} · Bal: {money(s.balanceDue ?? 0)}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDownloadSlip(s.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                          >
                            <Download className="h-3.5 w-3.5" />
                            PDF
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Salary Payment History + Receipt PDF */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="text-base font-bold text-slate-900">
                  My Salary Payment History
                </h2>
              </div>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date / Month</th>
                    <th className="px-4 py-3">Method &amp; Ref</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {salaryPayments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        No salary payments recorded yet.
                      </td>
                    </tr>
                  ) : (
                    salaryPayments.map((tx) => (
                      <tr key={tx.id} className={tx.status === 'reversed' ? 'bg-rose-50/40' : ''}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{fmtDate(tx.transactionDate)}</p>
                          <p className="text-xs text-slate-500">Month: {tx.salaryMonth}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <p className="font-medium">{tx.paymentMethod}</p>
                          {tx.referenceNumber && (
                            <p className="text-slate-500">Ref: {tx.referenceNumber}</p>
                          )}
                          {tx.status === 'reversed' && (
                            <p className="text-rose-700">Reversed: {tx.reversalReason}</p>
                          )}
                        </td>
                        <td
                          className={`px-4 py-3 font-bold ${
                            tx.status === 'reversed'
                              ? 'text-slate-400 line-through'
                              : 'text-emerald-700'
                          }`}
                        >
                          {money(tx.amount)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              tx.status === 'reversed'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {tx.status === 'reversed' ? 'Reversed' : 'Paid'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => downloadPaymentReceiptPdf({ payment: tx, company })}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            Receipt PDF
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}

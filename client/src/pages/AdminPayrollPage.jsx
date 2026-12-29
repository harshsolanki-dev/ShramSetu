import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  Settings,
  RefreshCw,
  Loader2,
  Eye,
  Download,
  Lock,
  Plus,
  X,
  AlertTriangle,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { downloadSalarySlipPdf } from '@/lib/salarySlipPdf';

function getCurrentMonthIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
}

function money(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(val || 0));
}

const WEEKDAYS = [
  [0, 'Sun'],
  [1, 'Mon'],
  [2, 'Tue'],
  [3, 'Wed'],
  [4, 'Thu'],
  [5, 'Fri'],
  [6, 'Sat'],
];

export default function AdminPayrollPage() {
  const { company } = useAuth();
  const [month, setMonth] = useState(getCurrentMonthIST());
  const [statusFilter, setStatusFilter] = useState('');
  const [payrolls, setPayrolls] = useState([]);
  const [totals, setTotals] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Settings modal
  const [showSettings, setShowSettings] = useState(false);
  const [weeklyOffDays, setWeeklyOffDays] = useState([0]);
  const [holidays, setHolidays] = useState([]);
  const [holidayInput, setHolidayInput] = useState('');
  const [paidLeaveDays, setPaidLeaveDays] = useState(0);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadPayrolls = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ month });
      if (statusFilter) params.set('status', statusFilter);
      const data = await apiRequest(`/payrolls?${params.toString()}`);
      setPayrolls(data.payrolls || []);
      setTotals(data.totals || null);
    } catch (err) {
      setError(err.message || 'Could not load payroll records.');
    } finally {
      setLoading(false);
    }
  }, [month, statusFilter]);

  useEffect(() => {
    loadPayrolls();
  }, [loadPayrolls]);

  const openSettings = async () => {
    setError('');
    try {
      const data = await apiRequest('/payrolls/settings');
      setWeeklyOffDays(data.settings.weeklyOffDays || [0]);
      setHolidays(data.settings.holidays || []);
      setPaidLeaveDays(data.settings.paidLeaveDays ?? 0);
      setShowSettings(true);
    } catch (err) {
      setError(err.message || 'Could not load payroll settings.');
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest('/payrolls/settings', {
        method: 'PATCH',
        body: {
          weeklyOffDays,
          holidays,
          paidLeaveDays: Number(paidLeaveDays),
        },
      });
      setNotice(data.message || 'Payroll settings saved.');
      setShowSettings(false);
    } catch (err) {
      setError(err.message || 'Could not save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest('/payrolls/generate', {
        method: 'POST',
        body: { month },
      });
      setNotice(data.message);
      await loadPayrolls();
    } catch (err) {
      setError(err.message || 'Could not generate payroll.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPdf = async (id) => {
    try {
      const data = await apiRequest(`/payrolls/${id}`);
      downloadSalarySlipPdf({ payroll: data.payroll, company: data.company || company });
    } catch (err) {
      setError(err.message || 'Could not generate PDF.');
    }
  };

  const toggleWeekday = (day) => {
    setWeeklyOffDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  const addHoliday = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(holidayInput)) return;
    setHolidays((prev) => (prev.includes(holidayInput) ? prev : [...prev, holidayInput].sort()));
    setHolidayInput('');
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Payroll
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Generate monthly drafts from attendance &amp; wage history, review day-wise breakdowns, add bonuses/deductions, approve &amp; lock slips.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/admin/payroll/advances"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100"
            >
              <Banknote className="h-4 w-4" />
              Advance Management
            </Link>
            <button
              type="button"
              onClick={openSettings}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <Settings className="h-4 w-4" />
              Calendar Settings
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Banknote className="h-4 w-4" />
              )}
              Generate {month} Payroll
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

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          >
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="approved">Approved (locked)</option>
          </select>
          <button
            type="button"
            onClick={loadPayrolls}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {totals && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Gross Pay</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{money(totals.grossPay)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Bonuses / Deductions</p>
              <p className="mt-1 text-sm font-bold text-emerald-700">
                +{money(totals.bonusTotal)}{' '}
                <span className="text-rose-600"> / -{money(totals.deductionTotal)}</span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Total Net Pay</p>
              <p className="mt-1 text-lg font-bold text-amber-700">{money(totals.netPay)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Draft / Approved</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {totals.draftCount} / {totals.approvedCount}
              </p>
            </div>
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Worker</th>
                <th className="px-4 py-3">Type / Rate</th>
                <th className="px-4 py-3">Payable Days</th>
                <th className="px-4 py-3">Gross Pay</th>
                <th className="px-4 py-3">Net Pay</th>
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
              ) : payrolls.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    No payroll generated for {month}. Click <strong>Generate {month} Payroll</strong> above to create drafts.
                  </td>
                </tr>
              ) : (
                payrolls.map((p) => {
                  const hasWarnings =
                    (p.warnings?.unmarkedDates?.length || 0) > 0 ||
                    (p.warnings?.missingCheckOutDates?.length || 0) > 0;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <Link
                          to={`/admin/payroll/${p.id}`}
                          className="font-semibold text-slate-900 hover:text-amber-700"
                        >
                          {p.workerSnapshot?.name}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {p.workerSnapshot?.workerCode} · {p.workerSnapshot?.siteName || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="capitalize text-slate-700">{p.wageTypeSnapshot}</span>
                        <p className="text-xs text-slate-500">{money(p.wageRateSnapshot)}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <strong>{p.payableDays}</strong>
                        <p className="text-[11px] text-slate-400">
                          P:{p.presentDays} H:{p.halfDays} PL:{p.paidLeaveDays}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-800">
                        {money(p.grossPay)}
                        {(p.totalAdvancePaid || 0) > 0 && (
                          <p className="text-[11px] font-medium text-orange-700">
                            Adv: -{money(p.totalAdvancePaid)}
                          </p>
                        )}
                        {(p.advanceExcessCarryForward || 0) > 0 && (
                          <p className="text-[10px] font-medium text-indigo-700">
                            Carry fwd: {money(p.advanceExcessCarryForward)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {money(p.finalPayableSalary ?? p.netPay)}
                        {p.status === 'approved' && (
                          <p className="text-[11px] font-normal text-slate-500">
                            Bal: {money(p.balanceDue ?? 0)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                              p.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {p.status === 'approved' && <Lock className="h-3 w-3" />}
                            {p.status}
                          </span>
                          {p.status === 'approved' && (
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                p.paymentStatus === 'paid'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : p.paymentStatus === 'partly_paid'
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {p.paymentStatus === 'paid'
                                ? 'Paid'
                                : p.paymentStatus === 'partly_paid'
                                ? 'Partly Paid'
                                : 'Unpaid'}
                            </span>
                          )}
                          {p.isProvisional && (
                            <span
                              className="inline-flex rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-800"
                              title="Month has not ended yet in Asia/Kolkata — cannot be approved yet"
                            >
                              Provisional
                            </span>
                          )}
                          {p.needsRecalculation && (
                            <span
                              className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-800"
                              title="Attendance changed after this draft was calculated"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Needs Recalc
                            </span>
                          )}
                          {p.status === 'draft' && hasWarnings && (
                            <AlertTriangle
                              className="h-4 w-4 text-orange-500"
                              title="Has unmarked days or missing check-outs"
                            />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <Link
                            to={`/admin/payroll/${p.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Review
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(p.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Download className="h-3.5 w-3.5" />
                            PDF
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Calendar Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                Payroll Calendar Settings
              </h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Weekly Off Days
                </label>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {WEEKDAYS.map(([idx, label]) => {
                    const active = weeklyOffDays.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => toggleWeekday(idx)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                          active
                            ? 'border-amber-600 bg-amber-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Default Paid Leave Days / Month (monthly workers)
                </label>
                <input
                  type="number"
                  min="0"
                  max="31"
                  step="0.5"
                  value={paidLeaveDays}
                  onChange={(e) => setPaidLeaveDays(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Company Holidays
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="date"
                    value={holidayInput}
                    onChange={(e) => setHolidayInput(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={addHoliday}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Plus className="h-4 w-4" />
                    Add
                  </button>
                </div>
                {holidays.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {holidays.map((h) => (
                      <span
                        key={h}
                        className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                      >
                        {h}
                        <button
                          type="button"
                          onClick={() => setHolidays((prev) => prev.filter((x) => x !== h))}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {savingSettings && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save settings
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

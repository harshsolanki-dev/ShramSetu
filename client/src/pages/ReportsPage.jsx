import { useCallback, useEffect, useState } from 'react';
import {
  FileBarChart2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { downloadReportCsv, downloadReportPdf } from '@/lib/reportExport';

function getCurrentMonthIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
}

function inr(val) {
  return `INR ${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const REPORT_CONFIG = {
  attendance: {
    title: 'Attendance Report',
    supportsDateRange: true,
    columns: [
      { key: 'workerCode', label: 'Code' },
      { key: 'workerName', label: 'Worker' },
      { key: 'siteName', label: 'Site' },
      { key: 'present', label: 'Present' },
      { key: 'halfDay', label: 'Half Day' },
      { key: 'absent', label: 'Absent' },
      { key: 'lateCount', label: 'Late' },
      { key: 'hoursDisplay', label: 'Hours' },
    ],
  },
  payroll: {
    title: 'Payroll Report',
    adminOnly: true,
    supportsDateRange: false,
    columns: [
      { key: 'workerCode', label: 'Code' },
      { key: 'workerName', label: 'Worker' },
      { key: 'siteName', label: 'Site' },
      { key: 'payableDays', label: 'Days' },
      { key: 'grossPay', label: 'Gross', pdfValue: (r) => inr(r.grossPay) },
      { key: 'totalAdvancePaid', label: 'Adv. Ded.', pdfValue: (r) => inr(r.totalAdvancePaid) },
      { key: 'finalPayableSalary', label: 'Final Payable', pdfValue: (r) => inr(r.finalPayableSalary) },
      { key: 'amountPaid', label: 'Paid', pdfValue: (r) => inr(r.amountPaid) },
      { key: 'balanceDue', label: 'Balance', pdfValue: (r) => inr(r.balanceDue) },
      { key: 'statusLabel', label: 'Status' },
    ],
  },
  payments: {
    title: 'Payments & Advances Report',
    adminOnly: true,
    supportsDateRange: true,
    columns: [
      { key: 'date', label: 'Date' },
      { key: 'category', label: 'Category' },
      { key: 'workerName', label: 'Worker' },
      { key: 'siteName', label: 'Site' },
      { key: 'salaryMonth', label: 'Month' },
      { key: 'method', label: 'Method' },
      { key: 'reference', label: 'Reference' },
      { key: 'amount', label: 'Amount', pdfValue: (r) => inr(r.amount) },
      { key: 'status', label: 'Status' },
    ],
  },
  inventory: {
    title: 'Inventory Report',
    supportsDateRange: true,
    columns: [
      { key: 'materialName', label: 'Material' },
      { key: 'unit', label: 'Unit' },
      { key: 'siteName', label: 'Site' },
      { key: 'openingQty', label: 'Opening' },
      { key: 'purchasedQty', label: 'Purchased' },
      { key: 'transferredInQty', label: 'Trf In' },
      { key: 'usedQty', label: 'Used' },
      { key: 'transferredOutQty', label: 'Trf Out' },
      { key: 'adjustmentNetQty', label: 'Adj.' },
      { key: 'currentStock', label: 'Stock' },
      { key: 'status', label: 'Alert' },
    ],
  },
  progress: {
    title: 'Project Progress Report',
    supportsDateRange: false,
    columns: [
      { key: 'projectName', label: 'Project' },
      { key: 'siteName', label: 'Site' },
      { key: 'milestoneCount', label: 'Milestones' },
      { key: 'completedCount', label: 'Completed' },
      { key: 'delayedCount', label: 'Delayed' },
      { key: 'completedWeight', label: 'Comp. Wt' },
      { key: 'totalWeight', label: 'Total Wt' },
      { key: 'progressPercent', label: 'Progress %', pdfValue: (r) => `${r.progressPercent}%` },
    ],
  },
};

export default function ReportsPage() {
  const { user, company } = useAuth();
  const isAdmin = user?.role === 'company_admin';

  const availableTabs = Object.entries(REPORT_CONFIG).filter(
    ([, cfg]) => isAdmin || !cfg.adminOnly
  );

  const [reportType, setReportType] = useState('attendance');
  const [month, setMonth] = useState(getCurrentMonthIST());
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [projectId, setProjectId] = useState('');
  const [siteId, setSiteId] = useState('');

  const [projects, setProjects] = useState([]);
  const [sites, setSites] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest('/projects').catch(() => ({ projects: [] })),
      apiRequest('/sites').catch(() => ({ sites: [] })),
    ]).then(([pRes, sRes]) => {
      setProjects(pRes.projects || []);
      setSites(sRes.sites || []);
    });
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (month) params.set('month', month);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (projectId) params.set('projectId', projectId);
      if (siteId) params.set('siteId', siteId);
      const data = await apiRequest(`/reports/${reportType}?${params.toString()}`);
      setReport(data);
    } catch (err) {
      setError(err.message || 'Could not generate report.');
    } finally {
      setLoading(false);
    }
  }, [reportType, month, startDate, endDate, projectId, siteId]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const cfg = REPORT_CONFIG[reportType];
  const summaryPairs = report?.summary
    ? Object.entries(report.summary).map(([k, v]) => [
        k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
        typeof v === 'number' &&
        /pay|gross|balance|paid|advance|disbursed|spend/i.test(k)
          ? inr(v)
          : String(v),
      ])
    : [];

  const handleExportCsv = () => {
    if (!report) return;
    downloadReportCsv({
      filename: `ShramSetu_${reportType}_${month || 'report'}.csv`,
      columns: cfg.columns,
      rows: report.rows || [],
    });
  };

  const handleExportPdf = () => {
    if (!report) return;
    downloadReportPdf({
      filename: `ShramSetu_${reportType}_${month || 'report'}.pdf`,
      title: cfg.title,
      subtitle: report.period,
      columns: cfg.columns,
      rows: report.rows || [],
      summaryPairs,
      company,
    });
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Reports &amp; Exports
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Generate live backend-calculated reports matching module totals, with formula-safe CSV and PDF downloads.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadReport}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!report || (report.rows || []).length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={!report || (report.rows || []).length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Export PDF
            </button>
          </div>
        </div>

        {/* Report Type Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {availableTabs.map(([key, c]) => (
            <button
              key={key}
              type="button"
              onClick={() => setReportType(key)}
              className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                reportType === key
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {c.title.replace(' Report', '')}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          {reportType !== 'progress' && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500">Month</label>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          )}
          {cfg.supportsDateRange && (
            <>
              <div>
                <label className="block text-[11px] font-medium text-slate-500">From Date (opt.)</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500">To Date (opt.)</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            </>
          )}
          <div>
            <label className="block text-[11px] font-medium text-slate-500">Project</label>
            <select
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setSiteId('');
              }}
              className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
            >
              <option value="">All projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500">Site</label>
            <select
              value={siteId}
              onChange={(e) => setSiteId(e.target.value)}
              className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
            >
              <option value="">All sites</option>
              {sites
                .filter((s) => !projectId || s.projectId === projectId || s.project?.id === projectId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* Summary Strip */}
        {summaryPairs.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {summaryPairs.map(([label, val]) => (
              <div key={label} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-[11px] text-slate-500">{label}</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">{val}</p>
              </div>
            ))}
          </div>
        )}

        {/* Table Preview */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900">
              {cfg.title} {report?.period ? `— ${report.period}` : ''}
            </h2>
            <span className="text-xs text-slate-500">
              {report?.rows?.length || 0} row(s)
            </span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                {cfg.columns.map((c) => (
                  <th key={c.key} className="px-4 py-3">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={cfg.columns.length} className="px-4 py-12 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-600" />
                  </td>
                </tr>
              ) : !report || (report.rows || []).length === 0 ? (
                <tr>
                  <td colSpan={cfg.columns.length} className="px-4 py-12 text-center text-slate-500">
                    <FileBarChart2 className="mx-auto mb-2 h-7 w-7 text-amber-600" />
                    No records found for this report and filter selection.
                  </td>
                </tr>
              ) : (
                report.rows.map((row, idx) => (
                  <tr key={idx} className={row.isReversed ? 'bg-rose-50/40 text-slate-400' : 'hover:bg-slate-50/70'}>
                    {cfg.columns.map((c) => (
                      <td key={c.key} className="px-4 py-2.5 text-slate-700">
                        {c.pdfValue ? c.pdfValue(row) : row[c.key] ?? '—'}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  );
}

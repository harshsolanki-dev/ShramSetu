import { useCallback, useEffect, useState } from 'react';
import {
  QrCode,
  CalendarDays,
  Table2,
  Settings,
  RefreshCw,
  Loader2,
  Pencil,
  History,
  Clock,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import ManualAttendanceModal from '@/components/attendance/ManualAttendanceModal';
import AuditLogModal from '@/components/attendance/AuditLogModal';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function StatusBadge({ status }) {
  if (!status) {
    return (
      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
        Unmarked
      </span>
    );
  }
  const map = {
    present: 'bg-emerald-100 text-emerald-800',
    half_day: 'bg-amber-100 text-amber-800',
    absent: 'bg-rose-100 text-rose-700',
    leave: 'bg-sky-100 text-sky-800',
  };
  const label = {
    present: 'Present',
    half_day: 'Half Day',
    absent: 'Absent',
    leave: 'Leave',
  };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${map[status] || map.absent}`}>
      {label[status] || status}
    </span>
  );
}

export default function AttendanceManagePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'company_admin';

  const [tab, setTab] = useState('qr');
  const [sites, setSites] = useState([]);
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [sitesLoading, setSitesLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // QR state
  const [qrData, setQrData] = useState(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  // Daily state
  const [date, setDate] = useState(getTodayIST());
  const [dailySiteFilter, setDailySiteFilter] = useState('');
  const [dailyRows, setDailyRows] = useState([]);
  const [dailySummary, setDailySummary] = useState(null);
  const [dailyLoading, setDailyLoading] = useState(false);

  // Monthly state
  const [month, setMonth] = useState(getTodayIST().slice(0, 7));
  const [monthlySiteFilter, setMonthlySiteFilter] = useState('');
  const [monthlyData, setMonthlyData] = useState(null);
  const [monthlyLoading, setMonthlyLoading] = useState(false);

  // Settings state (Admin only)
  const [settingsForm, setSettingsForm] = useState({
    shiftStartTime: '09:00',
    lateGraceMinutes: 15,
    halfDayHours: 4,
    fullDayHours: 8,
  });
  const [settingsSaving, setSettingsSaving] = useState(false);

  // Modals
  const [manualTarget, setManualTarget] = useState(null);
  const [auditTarget, setAuditTarget] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const endpoint = isAdmin ? '/sites' : '/sites/my';
        const data = await apiRequest(endpoint);
        if (!active) return;
        const list = data.sites || [];
        setSites(list);
        if (list.length > 0) setSelectedSiteId(list[0].id);
      } catch (err) {
        if (active) setError(err.message || 'Could not load sites.');
      } finally {
        if (active) setSitesLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  // Fetch QR for selected site
  const loadSiteQr = useCallback(async (siteId) => {
    if (!siteId) return;
    setQrLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/attendance/sites/${siteId}/qr`);
      setQrData(data);
      const remaining = Math.max(
        0,
        Math.round((new Date(data.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(remaining);
    } catch (err) {
      setError(err.message || 'Could not generate site QR.');
      setQrData(null);
    } finally {
      setQrLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'qr' && selectedSiteId) {
      loadSiteQr(selectedSiteId);
    }
  }, [tab, selectedSiteId, loadSiteQr]);

  // Live countdown & auto-refresh before expiry
  useEffect(() => {
    if (tab !== 'qr' || !qrData?.expiresAt || !selectedSiteId) return;
    const timer = setInterval(() => {
      const rem = Math.max(
        0,
        Math.ceil((new Date(qrData.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(rem);
      if (rem <= 1) {
        clearInterval(timer);
        loadSiteQr(selectedSiteId);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [tab, qrData, selectedSiteId, loadSiteQr]);

  // Load daily attendance
  const loadDaily = useCallback(async () => {
    setDailyLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ date });
      if (dailySiteFilter) params.set('siteId', dailySiteFilter);
      const data = await apiRequest(`/attendance/daily?${params.toString()}`);
      setDailyRows(data.rows || []);
      setDailySummary(data.summary || null);
    } catch (err) {
      setError(err.message || 'Could not load daily attendance.');
    } finally {
      setDailyLoading(false);
    }
  }, [date, dailySiteFilter]);

  useEffect(() => {
    if (tab === 'daily') loadDaily();
  }, [tab, loadDaily]);

  // Load monthly attendance
  const loadMonthly = useCallback(async () => {
    setMonthlyLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ month });
      if (monthlySiteFilter) params.set('siteId', monthlySiteFilter);
      const data = await apiRequest(`/attendance/monthly?${params.toString()}`);
      setMonthlyData(data);
    } catch (err) {
      setError(err.message || 'Could not load monthly attendance.');
    } finally {
      setMonthlyLoading(false);
    }
  }, [month, monthlySiteFilter]);

  useEffect(() => {
    if (tab === 'monthly') loadMonthly();
  }, [tab, loadMonthly]);

  // Load settings (Admin)
  useEffect(() => {
    if (tab !== 'settings' || !isAdmin) return;
    apiRequest('/attendance/settings')
      .then((data) => {
        if (data.settings) {
          setSettingsForm({
            shiftStartTime: data.settings.shiftStartTime || '09:00',
            lateGraceMinutes: data.settings.lateGraceMinutes ?? 15,
            halfDayHours: data.settings.halfDayHours ?? 4,
            fullDayHours: data.settings.fullDayHours ?? 8,
          });
        }
      })
      .catch((err) => setError(err.message || 'Could not load settings.'));
  }, [tab, isAdmin]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSettingsSaving(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest('/attendance/settings', {
        method: 'PATCH',
        body: {
          shiftStartTime: settingsForm.shiftStartTime,
          lateGraceMinutes: Number(settingsForm.lateGraceMinutes),
          halfDayHours: Number(settingsForm.halfDayHours),
          fullDayHours: Number(settingsForm.fullDayHours),
        },
      });
      setNotice(data.message || 'Attendance settings saved.');
    } catch (err) {
      setError(err.message || 'Could not save settings.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const tabClass = (key) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
      tab === key
        ? 'bg-amber-600 text-white shadow-sm'
        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
    }`;

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Attendance (QR + GPS)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Display the rotating 60-second Site QR, review daily &amp; monthly logs (IST / Asia/Kolkata), or mark attendance manually with an audit reason.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setTab('qr')} className={tabClass('qr')}>
            <QrCode className="h-4 w-4" />
            Site QR
          </button>
          <button type="button" onClick={() => setTab('daily')} className={tabClass('daily')}>
            <CalendarDays className="h-4 w-4" />
            Daily List
          </button>
          <button type="button" onClick={() => setTab('monthly')} className={tabClass('monthly')}>
            <Table2 className="h-4 w-4" />
            Monthly View
          </button>
          {isAdmin && (
            <button type="button" onClick={() => setTab('settings')} className={tabClass('settings')}>
              <Settings className="h-4 w-4" />
              Shift Settings
            </button>
          )}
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

        {/* TAB 1: SITE QR */}
        {tab === 'qr' && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            {sitesLoading ? (
              <div className="flex items-center justify-center py-12 text-sm text-slate-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
                Loading sites...
              </div>
            ) : sites.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                No active sites available. {isAdmin ? 'Add a project & site first.' : 'Ask your Company Admin to assign you a site.'}
              </p>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 md:items-center">
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Select Construction Site
                    </label>
                    <select
                      value={selectedSiteId}
                      onChange={(e) => setSelectedSiteId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    >
                      {sites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.attendanceRadiusMeters}m radius)
                        </option>
                      ))}
                    </select>
                  </div>

                  {qrData && (
                    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                      <p className="font-bold text-slate-900">{qrData.site.name}</p>
                      <p className="text-xs text-slate-600">{qrData.site.address}</p>
                      <p className="text-xs text-slate-600">
                        Allowed GPS radius:{' '}
                        <strong>{qrData.site.attendanceRadiusMeters} metres</strong>
                      </p>
                      <div className="pt-2">
                        <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-amber-600" />
                            Auto-refreshes in {secondsLeft}s
                          </span>
                          <span>{qrData.ttlSeconds}s TTL</span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full transition-all duration-1000 ${
                              secondsLeft <= 12 ? 'bg-rose-500' : 'bg-amber-600'
                            }`}
                            style={{
                              width: `${Math.min(100, (secondsLeft / (qrData.ttlSeconds || 60)) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => loadSiteQr(selectedSiteId)}
                    disabled={qrLoading}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-4 w-4 ${qrLoading ? 'animate-spin' : ''}`} />
                    Refresh QR now
                  </button>
                  <p className="text-xs text-slate-500">
                    Each QR is cryptographically signed for this site and expires in 60 seconds so photos cannot be shared remotely.
                  </p>
                </div>

                <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-6">
                  {qrLoading && !qrData ? (
                    <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
                  ) : qrData?.qrImageDataUrl ? (
                    <>
                      <img
                        src={qrData.qrImageDataUrl}
                        alt={`QR code for ${qrData.site.name}`}
                        className="h-64 w-64 rounded-lg border border-slate-200 bg-white p-2 shadow-sm sm:h-72 sm:w-72"
                      />
                      <p className="mt-3 text-xs font-medium text-slate-600">
                        Scan with ShramSetu Worker Attendance page
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-slate-500">Select a site to generate QR.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: DAILY LIST */}
        {tab === 'daily' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
              <select
                value={dailySiteFilter}
                onChange={(e) => setDailySiteFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              >
                <option value="">All accessible sites</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={loadDaily}
                disabled={dailyLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <RefreshCw className={`h-4 w-4 ${dailyLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {dailySummary && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  ['Total', dailySummary.totalWorkers, 'text-slate-900'],
                  ['Present', dailySummary.present, 'text-emerald-700'],
                  ['Half Day', dailySummary.half_day, 'text-amber-700'],
                  ['Absent', dailySummary.absent, 'text-rose-700'],
                  ['Unmarked', dailySummary.unmarked, 'text-slate-500'],
                  ['Late', dailySummary.lateCount, 'text-orange-700'],
                ].map(([label, value, color]) => (
                  <div key={label} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
                    <p className="text-xs font-medium text-slate-500">{label}</p>
                    <p className={`mt-1 text-xl font-bold ${color}`}>{value}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Worker</th>
                    <th className="px-4 py-3">Site</th>
                    <th className="px-4 py-3">Check-in</th>
                    <th className="px-4 py-3">Check-out</th>
                    <th className="px-4 py-3">Hours</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dailyLoading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-600" />
                      </td>
                    </tr>
                  ) : dailyRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        No active workers found for this filter.
                      </td>
                    </tr>
                  ) : (
                    dailyRows.map(({ worker, attendance }) => (
                      <tr key={worker.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{worker.name}</p>
                          <p className="text-xs text-slate-500">
                            {worker.workerCode} · {worker.designation}
                            {!worker.hasLogin && (
                              <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                No login
                              </span>
                            )}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {worker.assignedSite?.name || '—'}
                        </td>
                        <td className="px-4 py-3">
                          {attendance?.checkIn?.localTime ? (
                            <div>
                              <span className="font-medium text-slate-900">
                                {attendance.checkIn.localTime}
                              </span>
                              {attendance.isLate && (
                                <span className="ml-1.5 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-800">
                                  Late {attendance.lateMinutes}m
                                </span>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {attendance?.checkOut?.localTime || '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {attendance?.hoursWorked ? `${attendance.hoursWorked}h` : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={attendance?.status} />
                            {attendance?.source === 'manual' && (
                              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                                Manual
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setManualTarget({ worker, attendance })}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              {attendance ? 'Edit' : 'Mark'}
                            </button>
                            {attendance && (
                              <button
                                type="button"
                                onClick={() =>
                                  setAuditTarget({
                                    attendanceId: attendance.id,
                                    workerName: worker.name,
                                    date,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <History className="h-3.5 w-3.5" />
                                Log
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: MONTHLY VIEW */}
        {tab === 'monthly' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
              <select
                value={monthlySiteFilter}
                onChange={(e) => setMonthlySiteFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              >
                <option value="">All accessible sites</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-500">
                Legend: <strong className="text-emerald-700">P</strong>=Present ·{' '}
                <strong className="text-amber-700">H</strong>=Half Day ·{' '}
                <strong className="text-rose-700">A</strong>=Absent ·{' '}
                <strong className="text-orange-600">•</strong>=Late
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              {monthlyLoading ? (
                <div className="flex items-center justify-center py-12 text-sm text-slate-500">
                  <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
                  Loading monthly report...
                </div>
              ) : !monthlyData || monthlyData.rows.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  No active workers found for this month.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2.5 min-w-[150px]">
                        Worker
                      </th>
                      {Array.from({ length: monthlyData.daysInMonth }, (_, i) => i + 1).map(
                        (d) => (
                          <th key={d} className="px-1.5 py-2.5 text-center">
                            {d}
                          </th>
                        )
                      )}
                      <th className="px-2 py-2.5 text-center text-emerald-700">P</th>
                      <th className="px-2 py-2.5 text-center text-amber-700">H</th>
                      <th className="px-2 py-2.5 text-center text-rose-700">A</th>
                      <th className="px-2 py-2.5 text-center">Late</th>
                      <th className="px-2 py-2.5 text-center">Hrs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthlyData.rows.map(({ worker, days, summary }) => (
                      <tr key={worker.id}>
                        <td className="sticky left-0 z-10 bg-white px-3 py-2 font-medium text-slate-900">
                          <div>{worker.name}</div>
                          <div className="text-[10px] font-normal text-slate-400">
                            {worker.workerCode}
                          </div>
                        </td>
                        {Array.from({ length: monthlyData.daysInMonth }, (_, i) => i + 1).map(
                          (d) => {
                            const cell = days[d];
                            const label =
                              cell?.status === 'present'
                                ? 'P'
                                : cell?.status === 'half_day'
                                  ? 'H'
                                  : cell?.status === 'absent'
                                    ? 'A'
                                    : '·';
                            const cls =
                              cell?.status === 'present'
                                ? 'text-emerald-700 font-bold'
                                : cell?.status === 'half_day'
                                  ? 'text-amber-700 font-bold'
                                  : cell?.status === 'absent'
                                    ? 'text-rose-700 font-bold'
                                    : 'text-slate-300';
                            return (
                              <td
                                key={d}
                                className={`px-1 py-2 text-center ${cls}`}
                                title={cell ? `${cell.status}${cell.isLate ? ' (Late)' : ''} ${cell.hoursWorked}h` : 'Unmarked'}
                              >
                                {label}
                                {cell?.isLate && (
                                  <span className="text-orange-500">•</span>
                                )}
                              </td>
                            );
                          }
                        )}
                        <td className="px-2 py-2 text-center font-semibold text-emerald-700">
                          {summary.present}
                        </td>
                        <td className="px-2 py-2 text-center font-semibold text-amber-700">
                          {summary.half_day}
                        </td>
                        <td className="px-2 py-2 text-center font-semibold text-rose-700">
                          {summary.absent}
                        </td>
                        <td className="px-2 py-2 text-center text-orange-700">
                          {summary.lateCount}
                        </td>
                        <td className="px-2 py-2 text-center font-medium text-slate-700">
                          {summary.totalHours}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: SHIFT SETTINGS (ADMIN ONLY) */}
        {tab === 'settings' && isAdmin && (
          <div className="max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              Shift &amp; Attendance Rules
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Evaluated in <strong>Asia/Kolkata (IST)</strong> timezone using server time.
            </p>
            <form onSubmit={handleSaveSettings} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Shift start time (IST)
                  </label>
                  <input
                    type="time"
                    required
                    value={settingsForm.shiftStartTime}
                    onChange={(e) =>
                      setSettingsForm((p) => ({ ...p, shiftStartTime: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Late grace (minutes)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="180"
                    required
                    value={settingsForm.lateGraceMinutes}
                    onChange={(e) =>
                      setSettingsForm((p) => ({ ...p, lateGraceMinutes: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Half-day hours minimum
                  </label>
                  <input
                    type="number"
                    min="0.5"
                    max="12"
                    step="0.5"
                    required
                    value={settingsForm.halfDayHours}
                    onChange={(e) =>
                      setSettingsForm((p) => ({ ...p, halfDayHours: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Full-day hours minimum
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="24"
                    step="0.5"
                    required
                    value={settingsForm.fullDayHours}
                    onChange={(e) =>
                      setSettingsForm((p) => ({ ...p, fullDayHours: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={settingsSaving}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {settingsSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Save rules
              </button>
            </form>
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Hours worked &lt; {settingsForm.halfDayHours}h = Absent; between{' '}
                {settingsForm.halfDayHours}h and {settingsForm.fullDayHours}h = Half Day; &ge;{' '}
                {settingsForm.fullDayHours}h = Present.
              </span>
            </div>
          </div>
        )}
      </div>

      {manualTarget && (
        <ManualAttendanceModal
          worker={manualTarget.worker}
          date={date}
          attendance={manualTarget.attendance}
          onClose={() => setManualTarget(null)}
          onSaved={async (data) => {
            setManualTarget(null);
            setNotice(data.message || 'Attendance saved.');
            await loadDaily();
          }}
        />
      )}

      {auditTarget && (
        <AuditLogModal
          attendanceId={auditTarget.attendanceId}
          workerName={auditTarget.workerName}
          date={auditTarget.date}
          onClose={() => setAuditTarget(null)}
        />
      )}
    </AppLayout>
  );
}

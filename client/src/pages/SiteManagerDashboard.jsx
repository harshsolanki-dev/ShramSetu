import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  ReferenceLine,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  HardHat,
  MapPin,
  CalendarCheck2,
  Boxes,
  TrendingUp,
  ClipboardList,
  ShieldAlert,
  AlertOctagon,
  RefreshCw,
  Loader2,
  FileBarChart2,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';

export default function SiteManagerDashboard() {
  const { user, company } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/reports/dashboard');
      setData(res);
    } catch (err) {
      setError(err.message || 'Could not load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const kpis = data?.kpis;
  const charts = data?.charts;

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Welcome, {user?.name}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Assigned sites overview for <strong>{company?.name}</strong> · As of{' '}
              <strong>{data?.asOfDate || 'Today (IST)'}</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadDashboard}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              to="/manager/reports"
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
            >
              <FileBarChart2 className="h-4 w-4" />
              Site Reports
            </Link>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading assigned site metrics...
          </div>
        ) : kpis ? (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Link
                to="/manager/sites"
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-amber-300"
              >
                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                  <MapPin className="h-3.5 w-3.5 text-amber-600" />
                  Assigned Sites
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{kpis.activeSites}</p>
                <p className="text-[11px] text-slate-400">{kpis.activeProjects} active project(s)</p>
              </Link>

              <Link
                to="/manager/workers"
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-amber-300"
              >
                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                  <HardHat className="h-3.5 w-3.5 text-amber-600" />
                  Site Workers
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{kpis.activeWorkers.total}</p>
                <p className="text-[11px] text-slate-500">
                  Daily: <strong>{kpis.activeWorkers.daily}</strong> · Monthly:{' '}
                  <strong>{kpis.activeWorkers.monthly}</strong>
                </p>
              </Link>

              <Link
                to="/manager/attendance"
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-amber-300"
              >
                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                  <CalendarCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                  Today&apos;s Attendance
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {kpis.todayAttendance.present}{' '}
                  <span className="text-xs font-normal text-slate-400">present</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  H:{kpis.todayAttendance.halfDay} · A:{kpis.todayAttendance.absent} · Unm:
                  {kpis.todayAttendance.unmarked}
                </p>
              </Link>

              <Link
                to="/manager/inventory"
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-amber-300"
              >
                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Boxes className="h-3.5 w-3.5 text-rose-600" />
                  Low-Stock Items
                </p>
                <p className="mt-1 text-2xl font-bold text-rose-700">{kpis.lowStockItems}</p>
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Link to="/manager/progress" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="flex items-center gap-1 text-xs text-slate-500">
                  <TrendingUp className="h-3.5 w-3.5 text-orange-600" />
                  Delayed Milestones
                </p>
                <p className="mt-1 text-2xl font-bold text-orange-700">{kpis.delayedMilestones}</p>
              </Link>
              <Link to="/manager/tasks" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="flex items-center gap-1 text-xs text-slate-500">
                  <ClipboardList className="h-3.5 w-3.5 text-rose-600" />
                  Overdue Tasks
                </p>
                <p className="mt-1 text-2xl font-bold text-rose-700">{kpis.overdueTasks}</p>
              </Link>
              <Link to="/manager/safety" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="flex items-center gap-1 text-xs text-slate-500">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                  Open Incidents
                </p>
                <p className="mt-1 text-2xl font-bold text-amber-800">{kpis.openIncidents}</p>
              </Link>
              <Link
                to="/manager/problems"
                className={`rounded-xl border p-4 shadow-sm ${
                  (kpis.openProblems || 0) > 0
                    ? 'border-rose-200 bg-rose-50/50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <p className="flex items-center gap-1 text-xs text-slate-500">
                  <AlertOctagon className="h-3.5 w-3.5 text-rose-600" />
                  Open Site Problems
                </p>
                <p className="mt-1 text-2xl font-bold text-rose-700">{kpis.openProblems ?? 0}</p>
              </Link>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    Attendance Trend (Last 14 Days)
                  </h2>
                  <span className="text-[11px] text-slate-500">
                    * Dashed line = Weekly Off
                  </span>
                </div>
                <div className="mt-3 h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts?.attendanceTrend || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip
                        labelFormatter={(lbl, payload) => {
                          const item = payload?.[0]?.payload;
                          return item?.isWeeklyOff ? `${item.date} (Weekly Off)` : item?.date || lbl;
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      {(charts?.attendanceTrend || [])
                        .filter((d) => d.isWeeklyOff)
                        .map((d) => (
                          <ReferenceLine
                            key={d.date}
                            x={d.label}
                            stroke="#94a3b8"
                            strokeDasharray="3 3"
                            label={{ value: 'Off', position: 'top', fontSize: 10, fill: '#64748b' }}
                          />
                        ))}
                      <Bar dataKey="present" stackId="att" name="Present" fill="#059669" />
                      <Bar dataKey="halfDay" stackId="att" name="Half Day" fill="#d97706" />
                      <Bar dataKey="absent" stackId="att" name="Absent" fill="#e11d48" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-sm font-bold text-slate-900">
                  Assigned Site Progress (%)
                </h2>
                {(charts?.siteProgress || []).length === 0 ? (
                  <p className="py-16 text-center text-xs text-slate-500">No sites assigned yet.</p>
                ) : (
                  <div className="mt-3 h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts.siteProgress} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                        <YAxis type="category" dataKey="siteName" width={110} tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(v) => `${v}%`} />
                        <Bar dataKey="progressPercent" name="Progress %" fill="#d97706" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AppLayout>
  );
}

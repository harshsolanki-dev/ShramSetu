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
  FolderKanban,
  CalendarCheck2,
  Banknote,
  Wallet,
  Boxes,
  TrendingUp,
  ClipboardList,
  ShieldAlert,
  AlertOctagon,
  RefreshCw,
  FileBarChart2,
  MapPin,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import PageHeader from '@/components/ui/PageHeader';
import KpiCard from '@/components/ui/KpiCard';
import StatusBadge from '@/components/ui/StatusBadge';
import EmptyState from '@/components/ui/EmptyState';
import { ChartCardSkeleton, KpiRowSkeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';

function money(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(val || 0));
}

const TOOLTIP_STYLE = {
  backgroundColor: '#0F172A',
  border: '1px solid #1E293B',
  borderRadius: '8px',
  color: '#F8FAFC',
  fontSize: '12px',
  padding: '8px 12px',
};

export default function AdminDashboard() {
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

  const totalActiveWorkers = Number(kpis?.activeWorkers?.total || 0);
  const presentToday = Number(kpis?.todayAttendance?.present || 0);
  const attendancePct =
    totalActiveWorkers > 0
      ? Math.round((presentToday / totalActiveWorkers) * 100)
      : null;

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title={`Operations Overview`}
          badge={
            company?.code ? (
              <StatusBadge variant="neutral">{company.code}</StatusBadge>
            ) : null
          }
          subtitle={
            <>
              Signed in as <strong>{user?.name}</strong> ·{' '}
              <strong>{company?.name}</strong> · As of{' '}
              <span className="font-medium text-slate-800">
                {data?.asOfDate || 'Today (IST)'}
              </span>
            </>
          }
          actions={
            <>
              <button
                type="button"
                onClick={loadDashboard}
                disabled={loading}
                className="ss-btn-secondary"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <Link to="/admin/reports" className="ss-btn-primary">
                <FileBarChart2 className="h-4 w-4" />
                Open Reports
              </Link>
            </>
          }
        />

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="space-y-6">
            <KpiRowSkeleton count={5} />
            <KpiRowSkeleton count={5} />
            <div className="grid gap-5 lg:grid-cols-2">
              <ChartCardSkeleton />
              <ChartCardSkeleton />
              <ChartCardSkeleton />
              <ChartCardSkeleton />
            </div>
          </div>
        ) : kpis ? (
          <>
            {/* Row 1: Workforce, Projects & Payroll KPIs */}
            <section aria-label="Core operations metrics">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Workforce &amp; Financial Summary
              </h2>
              <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
                <KpiCard
                  to="/admin/projects"
                  label="Active Projects"
                  value={kpis.activeProjects}
                  subtext={`${kpis.activeSites} active site(s)`}
                  icon={FolderKanban}
                  tone="neutral"
                />

                <KpiCard
                  to="/admin/workers"
                  label="Active Workers"
                  value={kpis.activeWorkers.total}
                  subtext={`Daily: ${kpis.activeWorkers.daily} · Monthly: ${kpis.activeWorkers.monthly}`}
                  icon={HardHat}
                  tone="neutral"
                />

                <KpiCard
                  to="/admin/attendance"
                  label="Today's Attendance"
                  value={
                    <span>
                      {kpis.todayAttendance.present}
                      {attendancePct !== null && (
                        <span className="ml-1.5 text-xs font-semibold text-emerald-700">
                          ({attendancePct}%)
                        </span>
                      )}
                    </span>
                  }
                  subtext={`Half: ${kpis.todayAttendance.halfDay} · Absent: ${kpis.todayAttendance.absent} · Unm: ${kpis.todayAttendance.unmarked}`}
                  icon={CalendarCheck2}
                  tone="success"
                />

                <KpiCard
                  to="/admin/payroll"
                  label={`Payroll (${kpis.monthPayroll?.month || '—'})`}
                  value={money(kpis.monthPayroll?.totalPayable)}
                  subtext={
                    kpis.monthPayroll?.draftCount > 0
                      ? `${kpis.monthPayroll.draftCount} provisional draft(s)`
                      : `${kpis.monthPayroll?.approvedCount || 0} approved`
                  }
                  icon={Banknote}
                  tone="accent"
                />

                <KpiCard
                  to="/admin/payroll/advances"
                  label="Salary Pending"
                  value={money(kpis.salaryPending)}
                  subtext={`Adv. paid (${data.currentMonth}): ${money(kpis.advancesPaid)}`}
                  icon={Wallet}
                  tone={kpis.salaryPending > 0 ? 'warning' : 'neutral'}
                  className="col-span-2 lg:col-span-1"
                />
              </div>
            </section>

            {/* Row 2: Operational Risk & Attention KPIs */}
            <section aria-label="Operational alerts">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Requires Attention
              </h2>
              <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
                <KpiCard
                  to="/admin/inventory"
                  label="Low-Stock Items"
                  value={kpis.lowStockItems}
                  subtext={kpis.lowStockItems > 0 ? 'At or below minimum' : 'All stock healthy'}
                  icon={Boxes}
                  tone={kpis.lowStockItems > 0 ? 'danger' : 'neutral'}
                />

                <KpiCard
                  to="/admin/progress"
                  label="Delayed Milestones"
                  value={kpis.delayedMilestones}
                  subtext={kpis.delayedMilestones > 0 ? 'Past target deadline' : 'On schedule'}
                  icon={TrendingUp}
                  tone={kpis.delayedMilestones > 0 ? 'warning' : 'neutral'}
                />

                <KpiCard
                  to="/admin/tasks"
                  label="Overdue Tasks"
                  value={kpis.overdueTasks}
                  subtext={kpis.overdueTasks > 0 ? 'Open past deadline' : 'No overdue tasks'}
                  icon={ClipboardList}
                  tone={kpis.overdueTasks > 0 ? 'danger' : 'neutral'}
                />

                <KpiCard
                  to="/admin/safety"
                  label="Open Incidents"
                  value={kpis.openIncidents}
                  subtext={kpis.openIncidents > 0 ? 'Awaiting closure' : 'Zero open incidents'}
                  icon={ShieldAlert}
                  tone={kpis.openIncidents > 0 ? 'warning' : 'neutral'}
                />

                <KpiCard
                  to="/admin/problems"
                  label="Open Site Problems"
                  value={kpis.openProblems ?? 0}
                  subtext={(kpis.openProblems || 0) > 0 ? 'Active field reports' : 'All issues closed'}
                  icon={AlertOctagon}
                  tone={(kpis.openProblems || 0) > 0 ? 'danger' : 'neutral'}
                  className="col-span-2 lg:col-span-1"
                />
              </div>
            </section>

            {/* Charts Grid */}
            <section aria-label="Analytics charts">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Site Analytics
              </h2>
              <div className="grid gap-5 lg:grid-cols-2">
                {/* 1. Attendance Trend */}
                <div className="ss-surface p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Attendance Trend (Last 14 Days)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Daily workforce status across all active sites
                      </p>
                    </div>
                    <span className="text-[11px] font-medium text-slate-400">
                      Dashed line = Weekly Off
                    </span>
                  </div>
                  <div className="mt-4 h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts?.attendanceTrend || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 10, fill: '#64748B' }}
                          axisLine={{ stroke: '#CBD5E1' }}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: '#64748B' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={TOOLTIP_STYLE}
                          labelStyle={{ color: '#CBD5E1', marginBottom: '4px' }}
                          labelFormatter={(lbl, payload) => {
                            const item = payload?.[0]?.payload;
                            return item?.isWeeklyOff
                              ? `${item.date} (Weekly Off)`
                              : item?.date || lbl;
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 11, paddingTop: '8px' }} />
                        {(charts?.attendanceTrend || [])
                          .filter((d) => d.isWeeklyOff)
                          .map((d) => (
                            <ReferenceLine
                              key={d.date}
                              x={d.label}
                              stroke="#94A3B8"
                              strokeDasharray="3 3"
                              label={{
                                value: 'Off',
                                position: 'top',
                                fontSize: 10,
                                fill: '#64748B',
                              }}
                            />
                          ))}
                        <Bar dataKey="present" stackId="att" name="Present" fill="#059669" />
                        <Bar dataKey="halfDay" stackId="att" name="Half Day" fill="#D97706" />
                        <Bar
                          dataKey="absent"
                          stackId="att"
                          name="Absent"
                          fill="#E11D48"
                          radius={[3, 3, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 2. Payroll by Month */}
                <div className="ss-surface p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Payroll by Month
                      </h3>
                      <p className="text-xs text-slate-500">
                        Approved payable vs provisional drafts and salary paid
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts?.payrollByMonth || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis
                          dataKey="month"
                          tick={{ fontSize: 11, fill: '#64748B' }}
                          axisLine={{ stroke: '#CBD5E1' }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#64748B' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={TOOLTIP_STYLE}
                          labelStyle={{ color: '#CBD5E1', marginBottom: '4px' }}
                          formatter={(v) => money(v)}
                        />
                        <Legend wrapperStyle={{ fontSize: 11, paddingTop: '8px' }} />
                        <Bar
                          dataKey="approvedPayable"
                          name="Approved Payable"
                          fill="#EA580C"
                          radius={[3, 3, 0, 0]}
                        />
                        <Bar
                          dataKey="provisionalPayable"
                          name="Provisional (Draft)"
                          fill="#475569"
                          radius={[3, 3, 0, 0]}
                        />
                        <Bar
                          dataKey="totalPaid"
                          name="Salary Paid"
                          fill="#059669"
                          radius={[3, 3, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 3. Site Progress */}
                <div className="ss-surface p-5">
                  <div className="border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Site Progress (%)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Weighted milestone completion per active site
                    </p>
                  </div>
                  {(charts?.siteProgress || []).length === 0 ? (
                    <div className="mt-4">
                      <EmptyState
                        icon={MapPin}
                        title="No active sites yet"
                        description="Create a project and construction site to track milestone progress."
                      />
                    </div>
                  ) : (
                    <div className="mt-4 h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={charts.siteProgress} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                          <XAxis
                            type="number"
                            domain={[0, 100]}
                            unit="%"
                            tick={{ fontSize: 11, fill: '#64748B' }}
                            axisLine={{ stroke: '#CBD5E1' }}
                            tickLine={false}
                          />
                          <YAxis
                            type="category"
                            dataKey="siteName"
                            width={120}
                            tick={{ fontSize: 11, fill: '#334155' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            contentStyle={TOOLTIP_STYLE}
                            labelStyle={{ color: '#CBD5E1', marginBottom: '4px' }}
                            formatter={(v) => `${v}%`}
                          />
                          <Bar
                            dataKey="progressPercent"
                            name="Progress %"
                            fill="#0F172A"
                            radius={[0, 4, 4, 0]}
                            barSize={18}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                {/* 4. Workers by Site */}
                <div className="ss-surface p-5">
                  <div className="border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Active Workers by Site
                    </h3>
                    <p className="text-xs text-slate-500">
                      Daily wage vs monthly salary headcount distribution
                    </p>
                  </div>
                  {(charts?.workersBySite || []).length === 0 ? (
                    <div className="mt-4">
                      <EmptyState
                        icon={HardHat}
                        title="No active sites yet"
                        description="Assign workers to active sites to view workforce distribution."
                      />
                    </div>
                  ) : (
                    <div className="mt-4 h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={charts.workersBySite}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                          <XAxis
                            dataKey="siteName"
                            tick={{ fontSize: 11, fill: '#64748B' }}
                            axisLine={{ stroke: '#CBD5E1' }}
                            tickLine={false}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 11, fill: '#64748B' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            contentStyle={TOOLTIP_STYLE}
                            labelStyle={{ color: '#CBD5E1', marginBottom: '4px' }}
                          />
                          <Legend wrapperStyle={{ fontSize: 11, paddingTop: '8px' }} />
                          <Bar dataKey="daily" stackId="w" name="Daily Wage" fill="#EA580C" />
                          <Bar
                            dataKey="monthly"
                            stackId="w"
                            name="Monthly Salary"
                            fill="#334155"
                            radius={[3, 3, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        ) : null}
      </div>
    </AppLayout>
  );
}

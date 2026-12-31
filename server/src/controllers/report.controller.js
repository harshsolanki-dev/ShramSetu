import mongoose from 'mongoose';
import AdvancePayment from '../models/advancePayment.model.js';
import Attendance from '../models/attendance.model.js';
import InventoryTransaction from '../models/inventoryTransaction.model.js';
import Milestone from '../models/milestone.model.js';
import Payroll from '../models/payroll.model.js';
import ProblemReport from '../models/problemReport.model.js';
import Project from '../models/project.model.js';
import SafetyIncident from '../models/safetyIncident.model.js';
import Site from '../models/site.model.js';
import SiteStock from '../models/siteStock.model.js';
import Task from '../models/task.model.js';
import Transaction from '../models/transaction.model.js';
import Worker from '../models/worker.model.js';
import { AppError } from '../utils/errors.js';
import { getCurrentMonthIST, getPayrollPolicy, roundMoney } from '../utils/payroll.js';

function assertValidObjectId(id, label = 'ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

function getISTDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function round2(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
}

function computeProgress(completedWeight, totalWeight) {
  if (!totalWeight || totalWeight <= 0) return 0;
  return round2((completedWeight / totalWeight) * 100);
}

function getLastNDatesIST(n = 14, weeklyOffDays = [0]) {
  const dates = [];
  const todayStr = getISTDateString(new Date());
  const baseMs = Date.parse(`${todayStr}T00:00:00Z`);
  for (let i = n - 1; i >= 0; i--) {
    const dt = new Date(baseMs - i * 86400000);
    const iso = dt.toISOString().slice(0, 10);
    const isWeeklyOff = weeklyOffDays.includes(dt.getUTCDay());
    const shortDate = dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    dates.push({
      date: iso,
      label: isWeeklyOff ? `${shortDate}*` : shortDate,
      isWeeklyOff,
    });
  }
  return dates;
}

function getLastNMonthsIST(n = 6) {
  const cur = getCurrentMonthIST(new Date(), 'Asia/Kolkata');
  let [y, m] = cur.split('-').map(Number);
  const months = [];
  for (let i = 0; i < n; i++) {
    months.unshift(`${y}-${String(m).padStart(2, '0')}`);
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return months;
}

async function resolveScope(req) {
  const isManager = req.user.role === 'site_manager';
  const siteFilter = { companyId: req.companyId, isArchived: false };
  if (isManager) {
    siteFilter.assignedManagerId = req.user._id;
  }

  const allAllowedSites = await Site.find(siteFilter)
    .populate('projectId', 'name code status')
    .sort({ name: 1 });

  let scopedSites = allAllowedSites;

  if (req.query.projectId) {
    const pid = String(req.query.projectId);
    assertValidObjectId(pid, 'project ID');
    scopedSites = scopedSites.filter(
      (s) => String(s.projectId?._id || s.projectId) === pid
    );
  }

  if (req.query.siteId) {
    const sid = String(req.query.siteId);
    assertValidObjectId(sid, 'site ID');
    const found = allAllowedSites.find((s) => String(s._id) === sid);
    if (!found) {
      throw new AppError(
        isManager ? 403 : 404,
        isManager
          ? 'Access denied. You are not assigned to this site.'
          : 'Site not found in your company.'
      );
    }
    scopedSites = scopedSites.filter((s) => String(s._id) === sid);
  }

  const siteIds = scopedSites.map((s) => s._id);
  const projectIds = [
    ...new Set(scopedSites.map((s) => String(s.projectId?._id || s.projectId))),
  ].map((id) => new mongoose.Types.ObjectId(id));

  return { isManager, scopedSites, siteIds, projectIds };
}

// ============================================================================
// GET /api/reports/dashboard
// ============================================================================
export async function getDashboard(req, res) {
  const isManager = req.user.role === 'site_manager';
  const todayIST = getISTDateString(new Date());
  const currentMonth = getCurrentMonthIST(new Date(), 'Asia/Kolkata');

  const siteFilter = { companyId: req.companyId, isArchived: false };
  if (isManager) siteFilter.assignedManagerId = req.user._id;

  const sites = await Site.find(siteFilter)
    .populate('projectId', 'name code status')
    .sort({ name: 1 });
  const siteIds = sites.map((s) => s._id);
  const assignedProjectIds = [
    ...new Set(sites.map((s) => String(s.projectId?._id || s.projectId))),
  ];

  const policy = getPayrollPolicy(req.company);
  const last14 = getLastNDatesIST(14, policy.weeklyOffDays);
  const trendStart = last14[0].date;

  const [
    activeProjectsCount,
    activeWorkers,
    recentAttendance,
    siteStocks,
    milestones,
    openTasks,
    openIncidentsCount,
    openProblemsCount,
  ] = await Promise.all([
    Project.countDocuments({
      companyId: req.companyId,
      isArchived: false,
      status: { $in: ['Planning', 'Ongoing'] },
      ...(isManager ? { _id: { $in: assignedProjectIds } } : {}),
    }),
    Worker.find({
      companyId: req.companyId,
      status: 'active',
      ...(isManager ? { assignedSiteId: { $in: siteIds } } : {}),
    }).select('_id workerType assignedSiteId'),
    Attendance.find({
      companyId: req.companyId,
      date: { $gte: trendStart, $lte: todayIST },
      ...(isManager ? { siteId: { $in: siteIds } } : {}),
    }).select('date status'),
    SiteStock.find({
      companyId: req.companyId,
      ...(isManager ? { siteId: { $in: siteIds } } : {}),
    }).populate('materialId', 'minStockLevel'),
    Milestone.find({
      companyId: req.companyId,
      ...(isManager ? { siteId: { $in: siteIds } } : {}),
    }).select('siteId weight status deadline'),
    Task.find({
      companyId: req.companyId,
      status: { $ne: 'Completed' },
      ...(isManager ? { siteId: { $in: siteIds } } : {}),
    }).select('deadline status'),
    SafetyIncident.countDocuments({
      companyId: req.companyId,
      status: 'Open',
      ...(isManager ? { siteId: { $in: siteIds } } : {}),
    }),
    ProblemReport.countDocuments({
      companyId: req.companyId,
      status: { $nin: ['closed', 'rejected'] },
      ...(isManager ? { siteId: { $in: siteIds } } : {}),
    }),
  ]);

  // Active workers breakdown + workers by site
  let dailyCount = 0;
  let monthlyCount = 0;
  const workerSiteMap = new Map(
    sites.map((s) => [
      String(s._id),
      { siteId: s._id, siteName: s.name, daily: 0, monthly: 0, total: 0 },
    ])
  );
  for (const w of activeWorkers) {
    if (w.workerType === 'daily') dailyCount += 1;
    else monthlyCount += 1;
    const entry = workerSiteMap.get(String(w.assignedSiteId));
    if (entry) {
      entry.total += 1;
      if (w.workerType === 'daily') entry.daily += 1;
      else entry.monthly += 1;
    }
  }

  // Attendance trend (14 days) + today's attendance
  const trendMap = new Map(
    last14.map((d) => [d.date, { ...d, present: 0, halfDay: 0, absent: 0 }])
  );
  for (const a of recentAttendance) {
    const slot = trendMap.get(a.date);
    if (!slot) continue;
    if (a.status === 'present') slot.present += 1;
    else if (a.status === 'half_day') slot.halfDay += 1;
    else if (a.status === 'absent') slot.absent += 1;
  }
  const todaySlot = trendMap.get(todayIST) || { present: 0, halfDay: 0, absent: 0 };
  const todayAttendance = {
    date: todayIST,
    present: todaySlot.present,
    halfDay: todaySlot.halfDay,
    absent: todaySlot.absent,
    unmarked: Math.max(
      0,
      activeWorkers.length - (todaySlot.present + todaySlot.halfDay + todaySlot.absent)
    ),
  };

  // Low stock count
  const lowStockItems = siteStocks.filter(
    (s) => s.materialId && Number(s.quantity) <= Number(s.materialId.minStockLevel || 0)
  ).length;

  // Milestones: delayed count + per-site progress chart
  const siteProgMap = new Map(
    sites.map((s) => [
      String(s._id),
      {
        siteId: s._id,
        siteName: s.name,
        projectName: s.projectId?.name || '',
        totalWeight: 0,
        completedWeight: 0,
        progressPercent: 0,
        delayedCount: 0,
      },
    ])
  );
  let delayedMilestones = 0;
  for (const m of milestones) {
    const isDelayed =
      m.status !== 'Completed' && getISTDateString(new Date(m.deadline)) < todayIST;
    if (isDelayed) delayedMilestones += 1;
    const entry = siteProgMap.get(String(m.siteId));
    if (entry) {
      entry.totalWeight = round2(entry.totalWeight + Number(m.weight || 0));
      if (m.status === 'Completed') {
        entry.completedWeight = round2(entry.completedWeight + Number(m.weight || 0));
      }
      if (isDelayed) entry.delayedCount += 1;
    }
  }
  for (const entry of siteProgMap.values()) {
    entry.progressPercent = computeProgress(entry.completedWeight, entry.totalWeight);
  }

  // Overdue tasks
  const overdueTasks = openTasks.filter(
    (t) => t.deadline && getISTDateString(new Date(t.deadline)) < todayIST
  ).length;

  const response = {
    role: req.user.role,
    asOfDate: todayIST,
    currentMonth,
    kpis: {
      activeProjects: activeProjectsCount,
      activeSites: sites.length,
      activeWorkers: {
        total: activeWorkers.length,
        daily: dailyCount,
        monthly: monthlyCount,
      },
      todayAttendance,
      lowStockItems,
      delayedMilestones,
      overdueTasks,
      openIncidents: openIncidentsCount,
      openProblems: openProblemsCount,
    },
    charts: {
      attendanceTrend: [...trendMap.values()],
      siteProgress: [...siteProgMap.values()],
      workersBySite: [...workerSiteMap.values()],
    },
  };

  // Money figures & charts are strictly ADMIN ONLY (never returned to Site Manager)
  if (!isManager) {
    const last6Months = getLastNMonthsIST(6);
    const [recentPayrolls, unpaidApprovedPayrolls, monthPaidAdvances] =
      await Promise.all([
        Payroll.find({
          companyId: req.companyId,
          month: { $in: last6Months },
        }).select('month status grossPay finalPayableSalary netPay amountPaid balanceDue'),
        Payroll.find({
          companyId: req.companyId,
          status: 'approved',
          paymentStatus: { $in: ['unpaid', 'partly_paid'] },
        }).select('finalPayableSalary netPay amountPaid balanceDue'),
        AdvancePayment.find({
          companyId: req.companyId,
          salaryMonth: currentMonth,
          status: 'PAID',
          paymentMethod: { $ne: 'Carry Forward' },
        }).select('amountPaid'),
      ]);

    const payrollChartMap = new Map(
      last6Months.map((m) => [
        m,
        {
          month: m,
          approvedPayable: 0,
          provisionalPayable: 0,
          totalPaid: 0,
          totalPayable: 0,
        },
      ])
    );

    let monthGross = 0;
    let monthApproved = 0;
    let monthProvisional = 0;
    let monthDraftCount = 0;
    let monthApprovedCount = 0;

    for (const p of recentPayrolls) {
      const fp = roundMoney(p.finalPayableSalary ?? p.netPay ?? 0);
      const paid = roundMoney(p.amountPaid || 0);
      const bucket = payrollChartMap.get(p.month);
      if (bucket) {
        if (p.status === 'approved') {
          bucket.approvedPayable = roundMoney(bucket.approvedPayable + fp);
          bucket.totalPaid = roundMoney(bucket.totalPaid + paid);
        } else {
          bucket.provisionalPayable = roundMoney(bucket.provisionalPayable + fp);
        }
        bucket.totalPayable = roundMoney(
          bucket.approvedPayable + bucket.provisionalPayable
        );
      }

      if (p.month === currentMonth) {
        monthGross = roundMoney(monthGross + (p.grossPay || 0));
        if (p.status === 'approved') {
          monthApproved = roundMoney(monthApproved + fp);
          monthApprovedCount += 1;
        } else {
          monthProvisional = roundMoney(monthProvisional + fp);
          monthDraftCount += 1;
        }
      }
    }

    const advancesPaid = roundMoney(
      monthPaidAdvances.reduce((sum, a) => sum + Number(a.amountPaid || 0), 0)
    );
    const salaryPending = roundMoney(
      unpaidApprovedPayrolls.reduce((sum, p) => {
        const fp = p.finalPayableSalary ?? p.netPay ?? 0;
        const bal = p.balanceDue ?? Math.max(0, fp - (p.amountPaid || 0));
        return sum + Number(bal || 0);
      }, 0)
    );

    response.kpis.monthPayroll = {
      month: currentMonth,
      grossPay: monthGross,
      approvedPayable: monthApproved,
      provisionalDraftPayable: monthProvisional,
      totalPayable: roundMoney(monthApproved + monthProvisional),
      draftCount: monthDraftCount,
      approvedCount: monthApprovedCount,
    };
    response.kpis.advancesPaid = advancesPaid;
    response.kpis.salaryPending = salaryPending;
    response.charts.payrollByMonth = [...payrollChartMap.values()];
  }

  return res.json(response);
}

// ============================================================================
// GET /api/reports/:type  (attendance | payroll | payments | inventory | progress)
// ============================================================================
export async function getReport(req, res) {
  const type = String(req.params.type || '').toLowerCase();
  const validTypes = ['attendance', 'payroll', 'payments', 'inventory', 'progress'];
  if (!validTypes.includes(type)) {
    throw new AppError(400, `Report type must be one of: ${validTypes.join(', ')}.`);
  }

  const { isManager, scopedSites, siteIds, projectIds } = await resolveScope(req);

  if (isManager && (type === 'payroll' || type === 'payments')) {
    throw new AppError(
      403,
      'Access denied. Site Managers do not have access to financial payroll or payment reports.'
    );
  }

  const currentMonth = getCurrentMonthIST(new Date(), 'Asia/Kolkata');
  const month = req.query.month ? String(req.query.month) : currentMonth;
  if (req.query.month && !/^\d{4}-\d{2}$/.test(month)) {
    throw new AppError(400, 'Month must be in YYYY-MM format.');
  }

  const startDate = req.query.startDate ? String(req.query.startDate) : null;
  const endDate = req.query.endDate ? String(req.query.endDate) : null;
  if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    throw new AppError(400, 'startDate must be YYYY-MM-DD.');
  }
  if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    throw new AppError(400, 'endDate must be YYYY-MM-DD.');
  }

  // --- 1. ATTENDANCE REPORT ---
  if (type === 'attendance') {
    const filter = {
      companyId: req.companyId,
      siteId: { $in: siteIds },
    };
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = startDate;
      if (endDate) filter.date.$lte = endDate;
    } else {
      filter.date = { $regex: `^${month}-` };
    }

    const records = await Attendance.find(filter)
      .populate('workerId', 'workerCode name designation workerType')
      .populate('siteId', 'name')
      .sort({ date: -1 });

    const byWorker = new Map();
    for (const r of records) {
      if (!r.workerId) continue;
      const key = `${r.workerId._id}:${r.siteId?._id || ''}`;
      if (!byWorker.has(key)) {
        byWorker.set(key, {
          workerCode: r.workerId.workerCode,
          workerName: r.workerId.name,
          designation: r.workerId.designation,
          workerType: r.workerId.workerType,
          siteName: r.siteId?.name || '—',
          present: 0,
          halfDay: 0,
          absent: 0,
          lateCount: 0,
          recordedHours: 0,
          hasRecordedHours: false,
          missingTimeDays: 0,
        });
      }
      const row = byWorker.get(key);
      if (r.status === 'present') row.present += 1;
      else if (r.status === 'half_day') row.halfDay += 1;
      else if (r.status === 'absent') row.absent += 1;
      if (r.isLate) row.lateCount += 1;

      let hrs = Number(r.hoursWorked || 0);
      if (hrs <= 0 && r.checkIn?.time && r.checkOut?.time) {
        const diffHrs =
          (new Date(r.checkOut.time).getTime() - new Date(r.checkIn.time).getTime()) /
          3600000;
        if (diffHrs > 0) hrs = diffHrs;
      }

      if (hrs > 0) {
        row.recordedHours = round2(row.recordedHours + hrs);
        row.hasRecordedHours = true;
      } else if (r.status !== 'absent') {
        row.missingTimeDays += 1;
      }
    }

    const rows = [...byWorker.values()]
      .map((r) => ({
        workerCode: r.workerCode,
        workerName: r.workerName,
        designation: r.designation,
        workerType: r.workerType,
        siteName: r.siteName,
        present: r.present,
        halfDay: r.halfDay,
        absent: r.absent,
        lateCount: r.lateCount,
        totalHours: r.hasRecordedHours ? r.recordedHours : null,
        missingTimeDays: r.missingTimeDays,
        hoursDisplay: r.hasRecordedHours
          ? r.missingTimeDays > 0
            ? `${r.recordedHours}h (${r.missingTimeDays}d not recorded)`
            : `${r.recordedHours}h`
          : 'Not recorded',
      }))
      .sort((a, b) => a.workerName.localeCompare(b.workerName));

    const totalRecordedHours = round2(
      rows.reduce((sum, r) => sum + Number(r.totalHours || 0), 0)
    );
    const hasAnyHours = rows.some((r) => r.totalHours !== null);
    const summary = rows.reduce(
      (acc, r) => {
        acc.workers += 1;
        acc.present += r.present;
        acc.halfDay += r.halfDay;
        acc.absent += r.absent;
        acc.lateCount += r.lateCount;
        acc.missingTimeDays += r.missingTimeDays;
        return acc;
      },
      {
        workers: 0,
        present: 0,
        halfDay: 0,
        absent: 0,
        lateCount: 0,
        totalHours: hasAnyHours ? `${totalRecordedHours}h` : 'Not recorded',
        missingTimeDays: 0,
      }
    );

    return res.json({
      type: 'attendance',
      period: startDate || endDate ? `${startDate || 'Start'} to ${endDate || 'Today'}` : month,
      summary,
      rows,
    });
  }

  // --- 2. PAYROLL REPORT (Admin only; drafts labelled Provisional) ---
  if (type === 'payroll') {
    const filter = {
      companyId: req.companyId,
      month,
    };
    if (req.query.siteId || req.query.projectId) {
      filter.siteId = { $in: siteIds };
    }

    const payrolls = await Payroll.find(filter).sort({ 'workerSnapshot.name': 1 });

    const rows = payrolls.map((p) => {
      const fp = roundMoney(p.finalPayableSalary ?? p.netPay ?? 0);
      const paid = roundMoney(p.amountPaid || 0);
      const bal = roundMoney(p.balanceDue ?? Math.max(0, fp - paid));
      return {
        workerCode: p.workerSnapshot?.workerCode || '—',
        workerName: p.workerSnapshot?.name || '—',
        siteName: p.workerSnapshot?.siteName || '—',
        projectName: p.workerSnapshot?.projectName || '—',
        workerType: p.wageTypeSnapshot,
        payableDays: p.payableDays,
        grossPay: roundMoney(p.grossPay),
        bonusTotal: roundMoney(p.bonusTotal),
        deductionTotal: roundMoney(p.deductionTotal),
        totalAdvancePaid: roundMoney(p.totalAdvancePaid || 0),
        advanceExcessCarryForward: roundMoney(p.advanceExcessCarryForward || 0),
        finalPayableSalary: fp,
        amountPaid: paid,
        balanceDue: bal,
        status: p.status,
        statusLabel: p.status === 'draft' ? 'Provisional (Draft)' : 'Approved',
        paymentStatus: p.status === 'approved' ? p.paymentStatus || 'unpaid' : '—',
      };
    });

    const summary = rows.reduce(
      (acc, r) => {
        acc.records += 1;
        acc.grossPay = roundMoney(acc.grossPay + r.grossPay);
        acc.totalAdvancePaid = roundMoney(acc.totalAdvancePaid + r.totalAdvancePaid);
        acc.finalPayableSalary = roundMoney(acc.finalPayableSalary + r.finalPayableSalary);
        acc.amountPaid = roundMoney(acc.amountPaid + r.amountPaid);
        acc.balanceDue = roundMoney(acc.balanceDue + r.balanceDue);
        if (r.status === 'approved') {
          acc.approvedCount += 1;
          acc.approvedPayable = roundMoney(acc.approvedPayable + r.finalPayableSalary);
        } else {
          acc.provisionalCount += 1;
          acc.provisionalPayable = roundMoney(
            acc.provisionalPayable + r.finalPayableSalary
          );
        }
        return acc;
      },
      {
        records: 0,
        approvedCount: 0,
        provisionalCount: 0,
        grossPay: 0,
        totalAdvancePaid: 0,
        finalPayableSalary: 0,
        approvedPayable: 0,
        provisionalPayable: 0,
        amountPaid: 0,
        balanceDue: 0,
      }
    );

    return res.json({
      type: 'payroll',
      period: month,
      summary,
      rows,
    });
  }

  // --- 3. PAYMENTS & ADVANCES REPORT (Admin only; excludes reversed from totals) ---
  if (type === 'payments') {
    const txFilter = {
      companyId: req.companyId,
      type: 'salary_payment',
    };
    const advFilter = {
      companyId: req.companyId,
      status: 'PAID',
      paymentMethod: { $ne: 'Carry Forward' },
    };

    if (req.query.siteId || req.query.projectId) {
      txFilter.siteId = { $in: siteIds };
      advFilter.siteId = { $in: siteIds };
    }

    if (startDate || endDate) {
      const range = {};
      if (startDate) range.$gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) range.$lte = new Date(`${endDate}T23:59:59.999Z`);
      txFilter.transactionDate = range;
      advFilter.paymentDate = range;
    } else {
      txFilter.salaryMonth = month;
      advFilter.salaryMonth = month;
    }

    const [salaryTxs, paidAdvances] = await Promise.all([
      Transaction.find(txFilter)
        .populate('workerId', 'workerCode name')
        .populate('siteId', 'name')
        .sort({ transactionDate: -1 }),
      AdvancePayment.find(advFilter)
        .populate('workerId', 'workerCode name')
        .populate('siteId', 'name')
        .sort({ paymentDate: -1 }),
    ]);

    const rows = [
      ...salaryTxs.map((tx) => ({
        date: getISTDateString(new Date(tx.transactionDate)),
        category: 'Salary Payment',
        workerCode: tx.workerId?.workerCode || '—',
        workerName: tx.workerId?.name || '—',
        siteName: tx.siteId?.name || '—',
        salaryMonth: tx.salaryMonth || '—',
        method: tx.paymentMethod,
        reference: tx.referenceNumber || '—',
        amount: roundMoney(tx.amount),
        status: tx.status === 'reversed' ? 'Reversed (Excluded)' : 'Completed',
        isReversed: tx.status === 'reversed',
      })),
      ...paidAdvances.map((a) => ({
        date: a.paymentDate ? getISTDateString(new Date(a.paymentDate)) : '—',
        category: 'Salary Advance',
        workerCode: a.workerId?.workerCode || '—',
        workerName: a.workerId?.name || '—',
        siteName: a.siteId?.name || '—',
        salaryMonth: a.salaryMonth || '—',
        method: a.paymentMethod || '—',
        reference: a.transactionReference || '—',
        amount: roundMoney(a.amountPaid),
        status: 'Paid',
        isReversed: false,
      })),
    ].sort((a, b) => String(b.date).localeCompare(String(a.date)));

    const totalSalaryPaid = roundMoney(
      salaryTxs
        .filter((tx) => tx.status === 'completed')
        .reduce((sum, tx) => sum + Number(tx.amount || 0), 0)
    );
    const reversedSalaryCount = salaryTxs.filter((tx) => tx.status === 'reversed').length;
    const totalAdvancesPaid = roundMoney(
      paidAdvances.reduce((sum, a) => sum + Number(a.amountPaid || 0), 0)
    );

    return res.json({
      type: 'payments',
      period: startDate || endDate ? `${startDate || 'Start'} to ${endDate || 'Today'}` : month,
      summary: {
        totalSalaryPaid,
        reversedSalaryCount,
        totalAdvancesPaid,
        grandTotalDisbursed: roundMoney(totalSalaryPaid + totalAdvancesPaid),
        completedCount: rows.filter((r) => !r.isReversed).length,
      },
      rows,
    });
  }

  // --- 4. INVENTORY REPORT (Reuses SiteStock; hides prices for Site Manager) ---
  if (type === 'inventory') {
    const stocks = await SiteStock.find({
      companyId: req.companyId,
      siteId: { $in: siteIds },
    })
      .populate('materialId', 'name unit category minStockLevel')
      .populate('siteId', 'name')
      .populate('projectId', 'name')
      .sort({ updatedAt: -1 });

    const rows = stocks
      .filter((s) => s.materialId && s.siteId)
      .map((s) => {
        const qty = round2(s.quantity);
        const min = round2(s.materialId.minStockLevel || 0);
        return {
          materialName: s.materialId.name,
          category: s.materialId.category || 'General',
          unit: s.materialId.unit,
          siteName: s.siteId.name,
          projectName: s.projectId?.name || '—',
          openingQty: round2(s.openingQty),
          purchasedQty: round2(s.purchasedQty),
          transferredInQty: round2(s.transferredInQty),
          usedQty: round2(s.usedQty),
          transferredOutQty: round2(s.transferredOutQty),
          adjustmentNetQty: round2(s.adjustmentNetQty),
          currentStock: qty,
          minStockLevel: min,
          status: qty <= min ? 'Low Stock' : 'OK',
        };
      });

    const summary = {
      itemsTracked: rows.length,
      lowStockCount: rows.filter((r) => r.status === 'Low Stock').length,
      totalPurchasedQty: round2(rows.reduce((s, r) => s + r.purchasedQty, 0)),
      totalUsedQty: round2(rows.reduce((s, r) => s + r.usedQty, 0)),
    };

    if (!isManager) {
      const purchFilter = {
        companyId: req.companyId,
        siteId: { $in: siteIds },
        type: 'purchase',
        status: 'completed', // excludes reversed purchases!
      };
      if (startDate || endDate) {
        purchFilter.transactionDate = {};
        if (startDate) purchFilter.transactionDate.$gte = new Date(`${startDate}T00:00:00.000Z`);
        if (endDate) purchFilter.transactionDate.$lte = new Date(`${endDate}T23:59:59.999Z`);
      }
      const completedPurchases = await InventoryTransaction.find(purchFilter).select('totalPrice');
      summary.totalPurchaseSpend = roundMoney(
        completedPurchases.reduce((sum, p) => sum + Number(p.totalPrice || 0), 0)
      );
    }

    return res.json({
      type: 'inventory',
      period: startDate || endDate ? `${startDate || 'Start'} to ${endDate || 'Today'}` : 'Current Stock',
      summary,
      rows,
    });
  }

  // --- 5. PROJECT PROGRESS REPORT ---
  const todayIST = getISTDateString(new Date());
  const [projects, milestones] = await Promise.all([
    Project.find({
      companyId: req.companyId,
      isArchived: false,
      ...(isManager || req.query.projectId || req.query.siteId
        ? { _id: { $in: projectIds } }
        : {}),
    }).select('_id name code status'),
    Milestone.find({
      companyId: req.companyId,
      siteId: { $in: siteIds },
    }).select('projectId siteId weight status deadline'),
  ]);

  const rows = scopedSites.map((s) => {
    const siteMs = milestones.filter((m) => String(m.siteId) === String(s._id));
    const totalWeight = round2(siteMs.reduce((sum, m) => sum + Number(m.weight || 0), 0));
    const completedWeight = round2(
      siteMs
        .filter((m) => m.status === 'Completed')
        .reduce((sum, m) => sum + Number(m.weight || 0), 0)
    );
    const delayedCount = siteMs.filter(
      (m) => m.status !== 'Completed' && getISTDateString(new Date(m.deadline)) < todayIST
    ).length;

    return {
      projectName: s.projectId?.name || '—',
      siteName: s.name,
      milestoneCount: siteMs.length,
      completedCount: siteMs.filter((m) => m.status === 'Completed').length,
      delayedCount,
      completedWeight,
      totalWeight,
      progressPercent: computeProgress(completedWeight, totalWeight),
    };
  });

  const totalWeight = round2(rows.reduce((s, r) => s + r.totalWeight, 0));
  const completedWeight = round2(rows.reduce((s, r) => s + r.completedWeight, 0));

  return res.json({
    type: 'progress',
    period: `As of ${todayIST}`,
    summary: {
      projects: projects.length,
      sites: rows.length,
      totalMilestones: rows.reduce((s, r) => s + r.milestoneCount, 0),
      delayedMilestones: rows.reduce((s, r) => s + r.delayedCount, 0),
      overallProgressPercent: computeProgress(completedWeight, totalWeight),
    },
    rows,
  });
}

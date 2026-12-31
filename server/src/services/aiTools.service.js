import AdvancePayment from '../models/advancePayment.model.js';
import Attendance from '../models/attendance.model.js';
import Milestone from '../models/milestone.model.js';
import Payroll from '../models/payroll.model.js';
import ProblemReport from '../models/problemReport.model.js';
import SafetyIncident from '../models/safetyIncident.model.js';
import Site from '../models/site.model.js';
import SiteStock from '../models/siteStock.model.js';
import Task from '../models/task.model.js';
import Worker from '../models/worker.model.js';
import { getCurrentMonthIST, roundMoney } from '../utils/payroll.js';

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

function safeText(val, maxLen = 140) {
  if (!val) return '';
  return String(val).replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

function normalizeMonth(raw) {
  if (raw && /^\d{4}-\d{2}$/.test(String(raw).trim())) {
    return String(raw).trim();
  }
  return getCurrentMonthIST(new Date(), 'Asia/Kolkata');
}

function normalizeDate(raw) {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(String(raw).trim())) {
    return String(raw).trim();
  }
  return getISTDateString(new Date());
}

/**
 * Fixed whitelist of 8 strictly READ-ONLY backend functions.
 * Every function receives companyId ONLY from the authenticated Company Admin
 * (never from AI arguments) and strips sensitive PII (passwords, phones, addresses, emails).
 */
export const AI_TOOL_DECLARATIONS = [
  {
    name: 'get_attendance_summary',
    description:
      'Read-only: Get attendance summary for a specific date (YYYY-MM-DD, defaults to today IST) or a full month (YYYY-MM). Returns counts of present, half-day, absent, unmarked, late, and recorded hours.',
    parameters: {
      type: 'OBJECT',
      properties: {
        date: {
          type: 'STRING',
          description: 'Optional date in YYYY-MM-DD (Asia/Kolkata). Use for today or a specific day.',
        },
        month: {
          type: 'STRING',
          description: 'Optional month in YYYY-MM. Use for monthly attendance summary.',
        },
      },
    },
  },
  {
    name: 'get_payroll_summary',
    description:
      'Read-only: Get payroll summary for a month (YYYY-MM, defaults to current IST month). Separates Approved payroll from Provisional (Draft) payroll and shows gross, advances deducted, final payable, paid, and balance due.',
    parameters: {
      type: 'OBJECT',
      properties: {
        month: {
          type: 'STRING',
          description: 'Optional month in YYYY-MM format. Defaults to current month.',
        },
      },
    },
  },
  {
    name: 'get_pending_payments',
    description:
      'Read-only: Get all approved payroll records that still have unpaid or partly paid salary balances (balanceDue > 0).',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'get_advances_summary',
    description:
      'Read-only: Get worker salary advances summary for a month (YYYY-MM, defaults to current IST month): pending, approved-unpaid, paid (excluding carry-forward double counts), and rejected.',
    parameters: {
      type: 'OBJECT',
      properties: {
        month: {
          type: 'STRING',
          description: 'Optional month in YYYY-MM format. Defaults to current month.',
        },
      },
    },
  },
  {
    name: 'get_low_stock_items',
    description:
      'Read-only: Get all materials at construction sites where current stock is at or below minimum stock level.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'get_delayed_milestones',
    description:
      'Read-only: Get all delayed milestones (not completed and past deadline in Asia/Kolkata) along with site progress percentages.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'get_overdue_tasks',
    description:
      'Read-only: Get all overdue tasks (not completed and past deadline in Asia/Kolkata) with priority, site, and assigned worker names.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'get_open_incidents',
    description:
      'Read-only: Get all open safety incidents across company sites with severity, date, site, and corrective action.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'get_problem_reports_summary',
    description:
      'Read-only: Get a summary of site problem reports (open, AI-failed, resolved awaiting admin verification, closed, rejected) with category, effective severity, and dangerous flags.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
];

export const SITE_MANAGER_TOOL_NAMES = [
  'get_attendance_summary',
  'get_low_stock_items',
  'get_delayed_milestones',
  'get_overdue_tasks',
  'get_open_incidents',
  'get_problem_reports_summary',
];

const SITE_MANAGER_TOOL_SET = new Set(SITE_MANAGER_TOOL_NAMES);

export function getAllowedAiToolDeclarations(role = 'company_admin') {
  if (role === 'site_manager') {
    return AI_TOOL_DECLARATIONS.filter((d) => SITE_MANAGER_TOOL_SET.has(d.name));
  }
  return AI_TOOL_DECLARATIONS;
}

export function getAllowedAiToolNames(role = 'company_admin') {
  if (role === 'site_manager') {
    return [...SITE_MANAGER_TOOL_NAMES];
  }
  return Object.keys(HANDLERS);
}

const HANDLERS = {
  async get_attendance_summary(companyId, args = {}, scope = {}) {
    const todayIST = getISTDateString(new Date());
    const siteFilter = Array.isArray(scope.assignedSiteIds)
      ? { $in: scope.assignedSiteIds }
      : null;

    const workerQuery = { companyId, status: 'active' };
    if (siteFilter) workerQuery.assignedSiteId = siteFilter;
    const activeWorkerCount = await Worker.countDocuments(workerQuery);

    if (args.month && /^\d{4}-\d{2}$/.test(String(args.month).trim())) {
      const month = normalizeMonth(args.month);
      const attQuery = { companyId, date: { $regex: `^${month}-` } };
      if (siteFilter) attQuery.siteId = siteFilter;
      const records = await Attendance.find(attQuery)
        .populate('siteId', 'name')
        .select('status isLate hoursWorked checkIn checkOut siteId');

      let present = 0;
      let halfDay = 0;
      let absent = 0;
      let lateCount = 0;
      let recordedHours = 0;
      let missingTimeDays = 0;

      for (const r of records) {
        if (r.status === 'present') present += 1;
        else if (r.status === 'half_day') halfDay += 1;
        else if (r.status === 'absent') absent += 1;
        if (r.isLate) lateCount += 1;

        let hrs = Number(r.hoursWorked || 0);
        if (hrs <= 0 && r.checkIn?.time && r.checkOut?.time) {
          const diff = (new Date(r.checkOut.time) - new Date(r.checkIn.time)) / 3600000;
          if (diff > 0) hrs = diff;
        }
        if (hrs > 0) recordedHours = round2(recordedHours + hrs);
        else if (r.status !== 'absent') missingTimeDays += 1;
      }

      return {
        periodType: 'month',
        month,
        activeWorkers: activeWorkerCount,
        totalRecords: records.length,
        present,
        halfDay,
        absent,
        lateCount,
        recordedHours: recordedHours > 0 ? recordedHours : 'Not recorded',
        missingTimeDays,
      };
    }

    const date = normalizeDate(args.date || todayIST);
    const dayQuery = { companyId, date };
    if (siteFilter) dayQuery.siteId = siteFilter;
    const records = await Attendance.find(dayQuery)
      .populate('siteId', 'name')
      .select('status isLate hoursWorked siteId');

    let present = 0;
    let halfDay = 0;
    let absent = 0;
    let lateCount = 0;
    const bySite = new Map();

    for (const r of records) {
      if (r.status === 'present') present += 1;
      else if (r.status === 'half_day') halfDay += 1;
      else if (r.status === 'absent') absent += 1;
      if (r.isLate) lateCount += 1;

      const sName = safeText(r.siteId?.name || 'Unassigned Site', 80);
      if (!bySite.has(sName)) {
        bySite.set(sName, { siteName: sName, present: 0, halfDay: 0, absent: 0 });
      }
      const slot = bySite.get(sName);
      if (r.status === 'present') slot.present += 1;
      else if (r.status === 'half_day') slot.halfDay += 1;
      else if (r.status === 'absent') slot.absent += 1;
    }

    return {
      periodType: 'day',
      date,
      activeWorkers: activeWorkerCount,
      present,
      halfDay,
      absent,
      unmarked: Math.max(0, activeWorkerCount - (present + halfDay + absent)),
      lateCount,
      bySite: [...bySite.values()].slice(0, 20),
    };
  },

  async get_payroll_summary(companyId, args = {}) {
    const month = normalizeMonth(args.month);
    const payrolls = await Payroll.find({ companyId, month })
      .select(
        'workerSnapshot.workerCode workerSnapshot.name workerSnapshot.siteName wageTypeSnapshot status grossPay bonusTotal deductionTotal totalAdvancePaid advanceExcessCarryForward finalPayableSalary netPay amountPaid balanceDue paymentStatus'
      )
      .sort({ 'workerSnapshot.name': 1 });

    let grossPay = 0;
    let totalAdvancePaid = 0;
    let approvedPayable = 0;
    let provisionalDraftPayable = 0;
    let totalPaid = 0;
    let totalBalanceDue = 0;
    let approvedCount = 0;
    let provisionalDraftCount = 0;

    const items = payrolls.slice(0, 30).map((p) => {
      const fp = roundMoney(p.finalPayableSalary ?? p.netPay ?? 0);
      const paid = roundMoney(p.amountPaid || 0);
      const bal = roundMoney(p.balanceDue ?? Math.max(0, fp - paid));
      return {
        workerCode: safeText(p.workerSnapshot?.workerCode, 30),
        workerName: safeText(p.workerSnapshot?.name, 80),
        siteName: safeText(p.workerSnapshot?.siteName, 80),
        workerType: p.wageTypeSnapshot,
        status: p.status === 'draft' ? 'Provisional (Draft)' : 'Approved',
        grossPay: roundMoney(p.grossPay),
        advanceDeducted: roundMoney(p.totalAdvancePaid || 0),
        finalPayableSalary: fp,
        amountPaid: paid,
        balanceDue: bal,
        paymentStatus: p.status === 'approved' ? p.paymentStatus || 'unpaid' : 'not_approved',
      };
    });

    for (const p of payrolls) {
      const fp = roundMoney(p.finalPayableSalary ?? p.netPay ?? 0);
      const paid = roundMoney(p.amountPaid || 0);
      const bal = roundMoney(p.balanceDue ?? Math.max(0, fp - paid));
      grossPay = roundMoney(grossPay + (p.grossPay || 0));
      totalAdvancePaid = roundMoney(totalAdvancePaid + (p.totalAdvancePaid || 0));
      totalPaid = roundMoney(totalPaid + paid);
      totalBalanceDue = roundMoney(totalBalanceDue + bal);
      if (p.status === 'approved') {
        approvedCount += 1;
        approvedPayable = roundMoney(approvedPayable + fp);
      } else {
        provisionalDraftCount += 1;
        provisionalDraftPayable = roundMoney(provisionalDraftPayable + fp);
      }
    }

    return {
      month,
      currency: 'INR',
      recordCount: payrolls.length,
      approvedCount,
      provisionalDraftCount,
      grossPay,
      totalAdvanceDeducted: totalAdvancePaid,
      approvedPayable,
      provisionalDraftPayable,
      totalPayable: roundMoney(approvedPayable + provisionalDraftPayable),
      totalSalaryPaid: totalPaid,
      totalBalanceDue,
      records: items,
    };
  },

  async get_pending_payments(companyId) {
    const unpaid = await Payroll.find({
      companyId,
      status: 'approved',
      paymentStatus: { $in: ['unpaid', 'partly_paid'] },
    })
      .select(
        'month workerSnapshot.workerCode workerSnapshot.name workerSnapshot.siteName finalPayableSalary netPay amountPaid balanceDue paymentStatus'
      )
      .sort({ month: -1 });

    let totalPendingAmount = 0;
    const items = unpaid.slice(0, 30).map((p) => {
      const fp = roundMoney(p.finalPayableSalary ?? p.netPay ?? 0);
      const paid = roundMoney(p.amountPaid || 0);
      const bal = roundMoney(p.balanceDue ?? Math.max(0, fp - paid));
      return {
        month: p.month,
        workerCode: safeText(p.workerSnapshot?.workerCode, 30),
        workerName: safeText(p.workerSnapshot?.name, 80),
        siteName: safeText(p.workerSnapshot?.siteName, 80),
        finalPayableSalary: fp,
        amountPaid: paid,
        balanceDue: bal,
        paymentStatus: p.paymentStatus,
      };
    });

    for (const p of unpaid) {
      const fp = roundMoney(p.finalPayableSalary ?? p.netPay ?? 0);
      const bal = roundMoney(p.balanceDue ?? Math.max(0, fp - (p.amountPaid || 0)));
      totalPendingAmount = roundMoney(totalPendingAmount + bal);
    }

    return {
      currency: 'INR',
      pendingPayrollCount: unpaid.length,
      totalPendingSalary: totalPendingAmount,
      items,
    };
  },

  async get_advances_summary(companyId, args = {}) {
    const month = normalizeMonth(args.month);
    const advances = await AdvancePayment.find({
      companyId,
      salaryMonth: month,
    })
      .populate('workerId', 'workerCode name')
      .select(
        'workerId amountRequested amountApproved amountPaid status paymentMethod carriedForwardFromMonth'
      );

    let pendingAmount = 0;
    let approvedUnpaidAmount = 0;
    let paidOutAmount = 0;
    let carriedForwardAmount = 0;
    let pendingCount = 0;
    let approvedUnpaidCount = 0;
    let paidCount = 0;
    let rejectedCount = 0;

    for (const a of advances) {
      if (a.status === 'PENDING') {
        pendingCount += 1;
        pendingAmount = roundMoney(pendingAmount + Number(a.amountRequested || 0));
      } else if (a.status === 'APPROVED') {
        approvedUnpaidCount += 1;
        approvedUnpaidAmount = roundMoney(
          approvedUnpaidAmount + Number(a.amountApproved ?? a.amountRequested ?? 0)
        );
      } else if (a.status === 'PAID') {
        paidCount += 1;
        if (a.paymentMethod === 'Carry Forward') {
          carriedForwardAmount = roundMoney(
            carriedForwardAmount + Number(a.amountPaid || 0)
          );
        } else {
          paidOutAmount = roundMoney(paidOutAmount + Number(a.amountPaid || 0));
        }
      } else if (a.status === 'REJECTED') {
        rejectedCount += 1;
      }
    }

    return {
      month,
      currency: 'INR',
      totalRecords: advances.length,
      pendingCount,
      pendingAmount,
      approvedUnpaidCount,
      approvedUnpaidAmount,
      paidCount,
      paidOutAmount,
      carriedForwardAmount,
      rejectedCount,
    };
  },

  async get_low_stock_items(companyId, _args = {}, scope = {}) {
    const stockQuery = { companyId };
    if (Array.isArray(scope.assignedSiteIds)) {
      stockQuery.siteId = { $in: scope.assignedSiteIds };
    }
    const stocks = await SiteStock.find(stockQuery)
      .populate('materialId', 'name unit category minStockLevel')
      .populate('siteId', 'name')
      .sort({ quantity: 1 });

    const low = stocks
      .filter(
        (s) =>
          s.materialId &&
          s.siteId &&
          Number(s.quantity) <= Number(s.materialId.minStockLevel || 0)
      )
      .slice(0, 30)
      .map((s) => ({
        materialName: safeText(s.materialId.name, 80),
        unit: safeText(s.materialId.unit, 20),
        siteName: safeText(s.siteId.name, 80),
        currentStock: round2(s.quantity),
        minStockLevel: round2(s.materialId.minStockLevel || 0),
      }));

    return {
      lowStockCount: low.length,
      items: low,
    };
  },

  async get_delayed_milestones(companyId, _args = {}, scope = {}) {
    const todayIST = getISTDateString(new Date());
    const siteQuery = { companyId, isArchived: false };
    const msQuery = { companyId };
    if (Array.isArray(scope.assignedSiteIds)) {
      siteQuery._id = { $in: scope.assignedSiteIds };
      msQuery.siteId = { $in: scope.assignedSiteIds };
    }
    const [sites, milestones] = await Promise.all([
      Site.find(siteQuery)
        .populate('projectId', 'name')
        .select('_id name projectId'),
      Milestone.find(msQuery)
        .populate('siteId', 'name')
        .populate('projectId', 'name')
        .select('title siteId projectId deadline weight status')
        .sort({ deadline: 1 }),
    ]);

    const delayed = [];
    const siteProgressMap = new Map(
      sites.map((s) => [
        String(s._id),
        {
          siteName: safeText(s.name, 80),
          projectName: safeText(s.projectId?.name, 80),
          completedWeight: 0,
          totalWeight: 0,
        },
      ])
    );

    for (const m of milestones) {
      const sp = siteProgressMap.get(String(m.siteId?._id || m.siteId));
      if (sp) {
        sp.totalWeight = round2(sp.totalWeight + Number(m.weight || 0));
        if (m.status === 'Completed') {
          sp.completedWeight = round2(sp.completedWeight + Number(m.weight || 0));
        }
      }

      if (m.status !== 'Completed') {
        const deadlineStr = getISTDateString(new Date(m.deadline));
        if (deadlineStr < todayIST) {
          const daysDelayed = Math.max(
            1,
            Math.round(
              (Date.parse(`${todayIST}T00:00:00Z`) - Date.parse(`${deadlineStr}T00:00:00Z`)) /
                86400000
            )
          );
          delayed.push({
            title: safeText(m.title, 100),
            siteName: safeText(m.siteId?.name, 80),
            projectName: safeText(m.projectId?.name, 80),
            deadline: deadlineStr,
            daysDelayed,
            weight: Number(m.weight || 0),
            status: m.status,
          });
        }
      }
    }

    const siteProgress = [...siteProgressMap.values()].map((s) => ({
      siteName: s.siteName,
      projectName: s.projectName,
      progressPercent:
        s.totalWeight > 0 ? round2((s.completedWeight / s.totalWeight) * 100) : 0,
    }));

    return {
      asOfDate: todayIST,
      delayedCount: delayed.length,
      delayedMilestones: delayed.slice(0, 25),
      siteProgress: siteProgress.slice(0, 20),
    };
  },

  async get_overdue_tasks(companyId, _args = {}, scope = {}) {
    const todayIST = getISTDateString(new Date());
    const taskQuery = {
      companyId,
      status: { $ne: 'Completed' },
    };
    if (Array.isArray(scope.assignedSiteIds)) {
      taskQuery.siteId = { $in: scope.assignedSiteIds };
    }
    const tasks = await Task.find(taskQuery)
      .populate('siteId', 'name')
      .populate('assignedWorkerIds', 'name workerCode')
      .select('title siteId priority deadline status assignedWorkerIds')
      .sort({ deadline: 1 });

    const overdue = [];
    for (const t of tasks) {
      if (!t.deadline) continue;
      const deadlineStr = getISTDateString(new Date(t.deadline));
      if (deadlineStr < todayIST) {
        const daysOverdue = Math.max(
          1,
          Math.round(
            (Date.parse(`${todayIST}T00:00:00Z`) - Date.parse(`${deadlineStr}T00:00:00Z`)) /
              86400000
          )
        );
        overdue.push({
          title: safeText(t.title, 100),
          siteName: safeText(t.siteId?.name, 80),
          priority: t.priority,
          status: t.status,
          deadline: deadlineStr,
          daysOverdue,
          assignedWorkers: (t.assignedWorkerIds || []).map((w) =>
            safeText(w.name || w.workerCode, 60)
          ),
        });
      }
    }

    return {
      asOfDate: todayIST,
      overdueCount: overdue.length,
      tasks: overdue.slice(0, 25),
    };
  },

  async get_open_incidents(companyId, _args = {}, scope = {}) {
    const incQuery = {
      companyId,
      status: 'Open',
    };
    if (Array.isArray(scope.assignedSiteIds)) {
      incQuery.siteId = { $in: scope.assignedSiteIds };
    }
    const incidents = await SafetyIncident.find(incQuery)
      .populate('siteId', 'name')
      .select('incidentDate siteId severity description correctiveAction assignedPerson')
      .sort({ incidentDate: -1 })
      .limit(25);

    return {
      openIncidentCount: incidents.length,
      incidents: incidents.map((i) => ({
        date: getISTDateString(new Date(i.incidentDate)),
        siteName: safeText(i.siteId?.name, 80),
        severity: i.severity,
        description: safeText(i.description, 140),
        correctiveAction: safeText(i.correctiveAction, 140),
        assignedPerson: safeText(i.assignedPerson, 60),
      })),
    };
  },

  async get_problem_reports_summary(companyId, _args = {}, scope = {}) {
    const probQuery = { companyId };
    if (Array.isArray(scope.assignedSiteIds)) {
      probQuery.siteId = { $in: scope.assignedSiteIds };
    }
    const reports = await ProblemReport.find(probQuery)
      .populate('siteId', 'name')
      .select(
        'title siteId category status aiAnalysis.category aiAnalysis.severity aiAnalysis.isDangerous adminReview.correctedCategory adminReview.correctedSeverity createdAt'
      )
      .sort({ createdAt: -1 })
      .limit(100);

    let openCount = 0;
    let resolvedAwaitingVerification = 0;
    let aiFailedCount = 0;
    let closedCount = 0;
    let rejectedCount = 0;
    let dangerousOpenCount = 0;
    const byCategory = {};
    const openItems = [];

    for (const r of reports) {
      const cat =
        r.adminReview?.correctedCategory || r.aiAnalysis?.category || r.category || 'other_unidentified';
      const sev =
        r.adminReview?.correctedSeverity || r.aiAnalysis?.severity || 'Unrated';
      byCategory[cat] = (byCategory[cat] || 0) + 1;

      if (r.status === 'closed') closedCount += 1;
      else if (r.status === 'rejected') rejectedCount += 1;
      else {
        openCount += 1;
        if (r.status === 'resolved') resolvedAwaitingVerification += 1;
        if (r.status === 'ai_failed') aiFailedCount += 1;
        if (r.aiAnalysis?.isDangerous) dangerousOpenCount += 1;
        if (openItems.length < 20) {
          openItems.push({
            title: safeText(r.title, 100),
            siteName: safeText(r.siteId?.name, 80),
            category: cat,
            effectiveSeverity: sev,
            status: r.status,
            isDangerous: Boolean(r.aiAnalysis?.isDangerous),
            reportedDate: getISTDateString(new Date(r.createdAt)),
          });
        }
      }
    }

    return {
      totalReports: reports.length,
      openCount,
      resolvedAwaitingVerification,
      aiFailedCount,
      dangerousOpenCount,
      closedCount,
      rejectedCount,
      byCategory,
      openReports: openItems,
    };
  },
};

export const ALLOWED_AI_TOOL_NAMES = Object.keys(HANDLERS);

export async function executeWhitelistedAiTool(
  toolName,
  companyId,
  rawArgs = {},
  scope = {}
) {
  const role = scope.role || 'company_admin';
  if (role === 'site_manager' && !SITE_MANAGER_TOOL_SET.has(toolName)) {
    return {
      error:
        'Access denied: Site Managers cannot access payroll, salary payments, advances, or financial data.',
    };
  }
  const fn = HANDLERS[toolName];
  if (!fn) {
    return {
      error: `Tool "${toolName}" is not permitted. Only read-only summary functions are allowed.`,
    };
  }
  // companyId & assignedSiteIds are ALWAYS bound from the authenticated user — never from rawArgs!
  return fn(companyId, rawArgs || {}, scope);
}

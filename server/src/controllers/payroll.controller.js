import mongoose from 'mongoose';
import AdvancePayment from '../models/advancePayment.model.js';
import Attendance from '../models/attendance.model.js';
import AuditLog from '../models/auditLog.model.js';
import Company from '../models/company.model.js';
import Payroll from '../models/payroll.model.js';
import Transaction from '../models/transaction.model.js';
import Worker from '../models/worker.model.js';
import { notifyWorkerPayrollApproved } from '../services/notification.service.js';
import {
  findNextUnapprovedMonth,
  getEligiblePaidAdvancesForPayroll,
} from '../utils/advance.js';
import { AppError } from '../utils/errors.js';
import {
  calculatePayrollForWorker,
  getCurrentMonthIST,
  getPayrollPolicy,
  hasMonthEnded,
  roundMoney,
} from '../utils/payroll.js';
import { computePaymentStatus } from './payment.controller.js';

function assertValidObjectId(id, label = 'payroll ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

function summarizePayrollForAudit(p) {
  return {
    month: p.month,
    status: p.status,
    presentDays: p.presentDays,
    halfDays: p.halfDays,
    paidLeaveDays: p.paidLeaveDays,
    payableDays: p.payableDays,
    grossPay: p.grossPay,
    bonusTotal: p.bonusTotal,
    deductionTotal: p.deductionTotal,
    totalAdvanceEligible: p.totalAdvanceEligible ?? p.totalAdvancePaid ?? 0,
    totalAdvancePaid: p.totalAdvancePaid || 0,
    advanceExcessCarryForward: p.advanceExcessCarryForward || 0,
    finalPayableSalary: p.finalPayableSalary ?? p.netPay,
    netPay: p.netPay,
    amountPaid: p.amountPaid || 0,
    balanceDue: p.balanceDue ?? (p.finalPayableSalary ?? p.netPay ?? 0),
    paymentStatus: p.paymentStatus || 'unpaid',
  };
}

function recomputeAdjustmentTotals(payroll) {
  let bonus = 0;
  let deduction = 0;
  for (const adj of payroll.adjustments || []) {
    if (adj.type === 'bonus') bonus += Number(adj.amount);
    else if (adj.type === 'deduction') deduction += Number(adj.amount);
  }
  const eligibleAdvanceTotal = roundMoney(
    (payroll.advanceDeductionDetails || []).reduce(
      (sum, item) => sum + Number(item.amountPaid || 0),
      0
    )
  );
  payroll.bonusTotal = roundMoney(bonus);
  payroll.deductionTotal = roundMoney(deduction);

  const payableBeforeAdvances = roundMoney(
    payroll.grossPay + payroll.bonusTotal - payroll.deductionTotal
  );
  const capForAdvances = Math.max(0, payableBeforeAdvances);
  const advanceDeducted = roundMoney(Math.min(capForAdvances, eligibleAdvanceTotal));
  const excessCarryForward = roundMoney(Math.max(0, eligibleAdvanceTotal - advanceDeducted));
  const finalPayable = roundMoney(payableBeforeAdvances - advanceDeducted);

  payroll.totalAdvanceEligible = eligibleAdvanceTotal;
  payroll.totalAdvancePaid = advanceDeducted;
  payroll.advanceExcessCarryForward = excessCarryForward;
  payroll.finalPayableSalary = finalPayable;
  payroll.netPay = finalPayable;

  const payState = computePaymentStatus(finalPayable, payroll.amountPaid || 0);
  payroll.balanceDue = payState.balanceDue;
  payroll.paymentStatus = payState.paymentStatus;
}

function serializePayroll(
  p,
  { includeBreakdown = true, timeZone = 'Asia/Kolkata', latestAttendanceAt = null } = {}
) {
  const monthEnded = hasMonthEnded(p.month, timeZone);
  const isProvisional = p.status === 'draft' && !monthEnded;
  const needsRecalculation =
    p.status === 'draft' &&
    Boolean(
      latestAttendanceAt &&
        p.lastCalculatedAt &&
        new Date(latestAttendanceAt).getTime() > new Date(p.lastCalculatedAt).getTime()
    );

  const base = {
    id: p._id,
    companyId: p.companyId,
    workerId: p.workerId?._id || p.workerId,
    projectId: p.projectId,
    siteId: p.siteId,
    month: p.month,
    monthEnded,
    isProvisional,
    needsRecalculation,
    latestAttendanceAt: latestAttendanceAt || null,
    periodStart: p.periodStart,
    periodEnd: p.periodEnd,
    workerSnapshot: p.workerSnapshot,
    wageTypeSnapshot: p.wageTypeSnapshot,
    wageRateSnapshot: p.wageRateSnapshot,
    ratesUsed: p.ratesUsed,
    calendarSettingsSnapshot: p.calendarSettingsSnapshot,
    totalDaysInMonth: p.totalDaysInMonth,
    workingDaysInMonth: p.workingDaysInMonth,
    eligibleWorkingDays: p.eligibleWorkingDays,
    weeklyOffCount: p.weeklyOffCount,
    holidayCount: p.holidayCount,
    notJoinedDays: p.notJoinedDays,
    presentDays: p.presentDays,
    halfDays: p.halfDays,
    absentDays: p.absentDays,
    unmarkedDays: p.unmarkedDays,
    paidLeaveDays: p.paidLeaveDays,
    payableDays: p.payableDays,
    lateCount: p.lateCount,
    totalHoursWorked: p.totalHoursWorked,
    warnings: p.warnings,
    grossPay: p.grossPay,
    paidLeavePay: p.paidLeavePay,
    bonusTotal: p.bonusTotal,
    deductionTotal: p.deductionTotal,
    totalAdvanceEligible: p.totalAdvanceEligible ?? p.totalAdvancePaid ?? 0,
    totalAdvancePaid: p.totalAdvancePaid || 0,
    advanceExcessCarryForward: p.advanceExcessCarryForward || 0,
    advancePaymentIds: p.advancePaymentIds || [],
    advanceDeductionDetails: p.advanceDeductionDetails || [],
    overtimeHours: p.overtimeHours || 0,
    overtimePay: p.overtimePay || 0,
    netPay: p.netPay,
    finalPayableSalary: p.finalPayableSalary ?? p.netPay,
    amountPaid: p.amountPaid || 0,
    balanceDue:
      p.balanceDue ??
      roundMoney(Math.max(0, (p.finalPayableSalary ?? p.netPay ?? 0) - (p.amountPaid || 0))),
    paymentStatus:
      p.paymentStatus ||
      computePaymentStatus(p.finalPayableSalary ?? p.netPay ?? 0, p.amountPaid || 0)
        .paymentStatus,
    adjustments: (p.adjustments || []).map((a) => ({
      id: a._id,
      type: a.type,
      amount: a.amount,
      reason: a.reason,
      addedBy:
        a.addedBy && typeof a.addedBy === 'object' && a.addedBy._id
          ? { id: a.addedBy._id, name: a.addedBy.name }
          : null,
      createdAt: a.createdAt,
    })),
    status: p.status,
    lastCalculatedAt: p.lastCalculatedAt,
    approvedAt: p.approvedAt,
    approvedBy:
      p.approvedBy && typeof p.approvedBy === 'object' && p.approvedBy._id
        ? { id: p.approvedBy._id, name: p.approvedBy.name }
        : null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };

  if (includeBreakdown) {
    base.dailyBreakdown = p.dailyBreakdown || [];
  }

  return base;
}

async function createAudit({
  companyId,
  entityType = 'payroll',
  entityId,
  action,
  user,
  reason,
  oldValue = null,
  newValue,
  metadata = {},
}) {
  return AuditLog.create({
    companyId,
    entityType,
    entityId,
    action,
    performedBy: user._id,
    performedByRole: user.role,
    reason,
    oldValue,
    newValue,
    metadata,
  });
}

// --- Settings (Admin only) ---
export async function getPayrollSettings(req, res) {
  return res.json({ settings: getPayrollPolicy(req.company) });
}

export async function updatePayrollSettings(req, res) {
  const company = await Company.findById(req.companyId);
  if (!company) throw new AppError(404, 'Company not found.');

  const oldSettings = getPayrollPolicy(company);
  const updates = req.validatedBody;

  if (updates.weeklyOffDays !== undefined) {
    company.settings.weeklyOffDays = [...new Set(updates.weeklyOffDays)].sort();
  }
  if (updates.holidays !== undefined) {
    company.settings.holidays = [...new Set(updates.holidays)].sort();
  }
  if (updates.paidLeaveDays !== undefined) {
    company.settings.paidLeaveDays = updates.paidLeaveDays;
  }

  await company.save();
  const newSettings = getPayrollPolicy(company);

  await createAudit({
    companyId: req.companyId,
    entityType: 'company_settings',
    entityId: company._id,
    action: 'payroll_settings_update',
    user: req.user,
    reason: 'Updated payroll calendar settings',
    oldValue: oldSettings,
    newValue: newSettings,
  });

  return res.json({
    message: 'Payroll settings updated.',
    settings: newSettings,
  });
}

// --- Admin: Generate Draft Payroll (single worker or entire month) ---
export async function generatePayroll(req, res) {
  const { month, workerId } = req.validatedBody;
  const policy = getPayrollPolicy(req.company);

  let workers;
  if (workerId) {
    assertValidObjectId(workerId, 'worker ID');
    const worker = await Worker.findOne({ _id: workerId, companyId: req.companyId }).populate({
      path: 'assignedSiteId',
      select: 'name projectId',
      populate: { path: 'projectId', select: 'name' },
    });
    if (!worker) throw new AppError(404, 'Worker not found in your company.');

    const existing = await Payroll.findOne({
      companyId: req.companyId,
      workerId: worker._id,
      month,
    });
    if (existing) {
      throw new AppError(
        409,
        `Payroll for ${worker.name} for ${month} already exists (${existing.status}).`
      );
    }
    workers = [worker];
  } else {
    workers = await Worker.find({
      companyId: req.companyId,
      status: 'active',
    }).populate({
      path: 'assignedSiteId',
      select: 'name projectId',
      populate: { path: 'projectId', select: 'name' },
    });
  }

  if (workers.length === 0) {
    throw new AppError(400, 'No active workers found to generate payroll for.');
  }

  const created = [];
  const skipped = [];

  for (const worker of workers) {
    const existing = await Payroll.findOne({
      companyId: req.companyId,
      workerId: worker._id,
      month,
    });
    if (existing) {
      skipped.push({
        workerId: worker._id,
        workerName: worker.name,
        workerCode: worker.workerCode,
        reason: `Already generated (${existing.status})`,
      });
      continue;
    }

    const attendanceRecords = await Attendance.find({
      companyId: req.companyId,
      workerId: worker._id,
      date: { $regex: `^${month}-` },
    });

    const calc = calculatePayrollForWorker({
      worker,
      monthStr: month,
      attendanceRecords,
      policy,
    });

    const advData = await getEligiblePaidAdvancesForPayroll({
      companyId: req.companyId,
      workerId: worker._id,
      month,
    });

    const eligibleAdv = roundMoney(advData.totalAdvancePaid);
    const advanceDeducted = roundMoney(Math.min(Math.max(0, calc.grossPay), eligibleAdv));
    const advanceExcessCarryForward = roundMoney(Math.max(0, eligibleAdv - advanceDeducted));
    const finalPayable = roundMoney(calc.grossPay - advanceDeducted);
    const site = worker.assignedSiteId;
    const project = site?.projectId;

    const payroll = await Payroll.create({
      companyId: req.companyId,
      workerId: worker._id,
      projectId: project?._id || null,
      siteId: site?._id || null,
      month,
      ...calc,
      workerSnapshot: {
        name: worker.name,
        workerCode: worker.workerCode,
        designation: worker.designation,
        workerType: calc.wageTypeSnapshot,
        joiningDate: worker.joiningDate,
        siteName: site?.name || '',
        projectName: project?.name || '',
      },
      bonusTotal: 0,
      deductionTotal: 0,
      totalAdvanceEligible: eligibleAdv,
      totalAdvancePaid: advanceDeducted,
      advanceExcessCarryForward,
      advancePaymentIds: advData.advancePaymentIds,
      advanceDeductionDetails: advData.advanceDeductionDetails,
      overtimeHours: 0,
      overtimePay: 0,
      netPay: finalPayable,
      finalPayableSalary: finalPayable,
      amountPaid: 0,
      balanceDue: finalPayable,
      paymentStatus: computePaymentStatus(finalPayable, 0).paymentStatus,
      adjustments: [],
      status: 'draft',
      generatedBy: req.user._id,
      lastCalculatedAt: new Date(),
    });

    await createAudit({
      companyId: req.companyId,
      entityId: payroll._id,
      action: 'payroll_generate',
      user: req.user,
      reason: `Generated draft payroll for ${month}`,
      oldValue: null,
      newValue: summarizePayrollForAudit(payroll),
      metadata: { workerName: worker.name, workerCode: worker.workerCode, month },
    });

    created.push(
      serializePayroll(payroll, {
        includeBreakdown: false,
        timeZone: policy.timezone,
      })
    );
  }

  return res.status(created.length > 0 ? 201 : 200).json({
    message:
      created.length > 0
        ? `Generated ${created.length} draft payroll record(s) for ${month}${
            skipped.length > 0 ? ` (${skipped.length} skipped — already exist).` : '.'
          }`
        : `All ${skipped.length} worker(s) already have payroll for ${month}.`,
    createdCount: created.length,
    skippedCount: skipped.length,
    payrolls: created,
    skipped,
  });
}

async function getLatestAttendanceMap(companyId, payrolls) {
  const draftPayrolls = payrolls.filter((p) => p.status === 'draft');
  if (draftPayrolls.length === 0) return new Map();

  const months = [...new Set(draftPayrolls.map((p) => p.month))];
  const workerIds = [...new Set(draftPayrolls.map((p) => p.workerId?._id || p.workerId))];

  const dateOr = months.map((m) => ({ date: { $regex: `^${m}-` } }));
  const [attRows, advRows] = await Promise.all([
    Attendance.aggregate([
      {
        $match: {
          companyId: new mongoose.Types.ObjectId(companyId),
          workerId: { $in: workerIds.map((id) => new mongoose.Types.ObjectId(id)) },
          $or: dateOr,
        },
      },
      {
        $project: {
          workerId: 1,
          month: { $substr: ['$date', 0, 7] },
          updatedAt: 1,
        },
      },
      {
        $group: {
          _id: { workerId: '$workerId', month: '$month' },
          latestAt: { $max: '$updatedAt' },
        },
      },
    ]),
    AdvancePayment.aggregate([
      {
        $match: {
          companyId: new mongoose.Types.ObjectId(companyId),
          workerId: { $in: workerIds.map((id) => new mongoose.Types.ObjectId(id)) },
          salaryMonth: { $in: months },
          status: 'PAID',
        },
      },
      {
        $group: {
          _id: { workerId: '$workerId', month: '$salaryMonth' },
          latestAt: { $max: '$updatedAt' },
        },
      },
    ]),
  ]);

  const result = new Map();
  for (const r of [...attRows, ...advRows]) {
    const key = `${r._id.workerId}:${r._id.month}`;
    const existing = result.get(key);
    if (!existing || new Date(r.latestAt) > new Date(existing)) {
      result.set(key, r.latestAt);
    }
  }
  return result;
}

// --- Admin: List Payrolls ---
export async function listPayrolls(req, res) {
  const policy = getPayrollPolicy(req.company);
  const filter = { companyId: req.companyId };
  if (req.query.month) {
    const m = String(req.query.month);
    if (!/^\d{4}-\d{2}$/.test(m)) {
      throw new AppError(400, 'Month must be in YYYY-MM format.');
    }
    filter.month = m;
  }
  if (req.query.status) {
    const s = String(req.query.status);
    if (!['draft', 'approved'].includes(s)) {
      throw new AppError(400, 'Status must be draft or approved.');
    }
    filter.status = s;
  }
  if (req.query.workerId) {
    assertValidObjectId(String(req.query.workerId), 'worker ID');
    filter.workerId = req.query.workerId;
  }

  const payrolls = await Payroll.find(filter)
    .populate('approvedBy', 'name')
    .sort({ month: -1, 'workerSnapshot.name': 1 });

  const latestMap = await getLatestAttendanceMap(req.companyId, payrolls);

  const totals = payrolls.reduce(
    (acc, p) => {
      const fp = p.finalPayableSalary ?? p.netPay ?? 0;
      const paid = p.amountPaid || 0;
      const bal = p.balanceDue ?? roundMoney(Math.max(0, fp - paid));
      acc.grossPay = roundMoney(acc.grossPay + p.grossPay);
      acc.bonusTotal = roundMoney(acc.bonusTotal + p.bonusTotal);
      acc.deductionTotal = roundMoney(acc.deductionTotal + p.deductionTotal);
      acc.netPay = roundMoney(acc.netPay + fp);
      acc.amountPaid = roundMoney(acc.amountPaid + paid);
      acc.balanceDue = roundMoney(acc.balanceDue + bal);
      if (p.status === 'draft') acc.draftCount += 1;
      else acc.approvedCount += 1;
      return acc;
    },
    {
      grossPay: 0,
      bonusTotal: 0,
      deductionTotal: 0,
      netPay: 0,
      amountPaid: 0,
      balanceDue: 0,
      draftCount: 0,
      approvedCount: 0,
    }
  );

  return res.json({
    count: payrolls.length,
    currentMonthIST: getCurrentMonthIST(new Date(), policy.timezone),
    totals,
    payrolls: payrolls.map((p) =>
      serializePayroll(p, {
        includeBreakdown: false,
        timeZone: policy.timezone,
        latestAttendanceAt:
          latestMap.get(`${p.workerId?._id || p.workerId}:${p.month}`) || null,
      })
    ),
  });
}

// --- Worker: Own APPROVED Slips Only ---
export async function listMyPayrolls(req, res) {
  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  });
  if (!worker) {
    throw new AppError(
      404,
      'No worker profile is linked to your login account yet.'
    );
  }

  const payrolls = await Payroll.find({
    companyId: req.companyId,
    workerId: worker._id,
    status: 'approved', // Workers see ONLY approved slips.
  })
    .populate('approvedBy', 'name')
    .sort({ month: -1 });

  return res.json({
    count: payrolls.length,
    payrolls: payrolls.map((p) => serializePayroll(p, { includeBreakdown: true })),
  });
}

// --- View Single Payroll (Admin: any in company; Worker: own APPROVED only; Site Manager: blocked) ---
export async function getPayrollById(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const payroll = await Payroll.findOne({
    _id: id,
    companyId: req.companyId,
  })
    .populate('approvedBy', 'name')
    .populate('adjustments.addedBy', 'name');

  if (!payroll) {
    throw new AppError(404, 'Payroll record not found.');
  }

  if (req.user.role === 'worker') {
    const worker = await Worker.findOne({
      companyId: req.companyId,
      userId: req.user._id,
    }).select('_id');
    if (!worker || String(payroll.workerId) !== String(worker._id)) {
      throw new AppError(403, 'Access denied. You can only view your own salary slips.');
    }
    if (payroll.status !== 'approved') {
      throw new AppError(
        403,
        'This salary slip is still a draft and not available yet.'
      );
    }
  }

  const policy = getPayrollPolicy(req.company);
  const latestMap = await getLatestAttendanceMap(req.companyId, [payroll]);

  return res.json({
    payroll: serializePayroll(payroll, {
      includeBreakdown: true,
      timeZone: policy.timezone,
      latestAttendanceAt:
        latestMap.get(`${payroll.workerId}:${payroll.month}`) || null,
    }),
    company: {
      name: req.company.name,
      code: req.company.code,
      address: req.company.address || '',
      email: req.company.email || '',
      phone: req.company.phone || '',
    },
  });
}

// --- Admin: Recalculate DRAFT ---
export async function recalculatePayroll(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const payroll = await Payroll.findOne({ _id: id, companyId: req.companyId });
  if (!payroll) throw new AppError(404, 'Payroll record not found.');
  if (payroll.status === 'approved') {
    throw new AppError(
      409,
      'Approved payroll is locked and cannot be recalculated.'
    );
  }

  const worker = await Worker.findOne({
    _id: payroll.workerId,
    companyId: req.companyId,
  }).populate({
    path: 'assignedSiteId',
    select: 'name projectId',
    populate: { path: 'projectId', select: 'name' },
  });
  if (!worker) throw new AppError(404, 'Linked worker not found.');

  const oldValue = summarizePayrollForAudit(payroll);
  const policy = getPayrollPolicy(req.company);
  const attendanceRecords = await Attendance.find({
    companyId: req.companyId,
    workerId: worker._id,
    date: { $regex: `^${payroll.month}-` },
  });

  const calc = calculatePayrollForWorker({
    worker,
    monthStr: payroll.month,
    attendanceRecords,
    policy,
    paidLeaveOverride: payroll.paidLeaveDays,
  });

  const advData = await getEligiblePaidAdvancesForPayroll({
    companyId: req.companyId,
    workerId: worker._id,
    month: payroll.month,
    currentPayrollId: payroll._id,
  });

  Object.assign(payroll, calc);
  payroll.advancePaymentIds = advData.advancePaymentIds;
  payroll.advanceDeductionDetails = advData.advanceDeductionDetails;
  payroll.totalAdvancePaid = advData.totalAdvancePaid;
  const site = worker.assignedSiteId;
  const project = site?.projectId;
  payroll.workerSnapshot = {
    name: worker.name,
    workerCode: worker.workerCode,
    designation: worker.designation,
    workerType: calc.wageTypeSnapshot,
    joiningDate: worker.joiningDate,
    siteName: site?.name || '',
    projectName: project?.name || '',
  };
  payroll.lastCalculatedAt = new Date();
  recomputeAdjustmentTotals(payroll);

  if (payroll.finalPayableSalary < 0 && !req.body?.allowNegativeException) {
    throw new AppError(
      400,
      'Recalculation would make final payable salary negative due to manual deductions. Remove deductions or pass an authorized exception.'
    );
  }

  await payroll.save();
  await createAudit({
    companyId: req.companyId,
    entityId: payroll._id,
    action: 'payroll_recalculate',
    user: req.user,
    reason: 'Recalculated draft payroll from latest attendance and wage history',
    oldValue,
    newValue: summarizePayrollForAudit(payroll),
  });

  await payroll.populate('adjustments.addedBy', 'name');
  return res.json({
    message: 'Draft payroll recalculated successfully.',
    payroll: serializePayroll(payroll, { includeBreakdown: true }),
  });
}

// --- Admin: Update Paid Leave on DRAFT (Monthly workers) ---
export async function updatePaidLeave(req, res) {
  const { id } = req.params;
  const { paidLeaveDays, reason } = req.validatedBody;
  assertValidObjectId(id);

  const payroll = await Payroll.findOne({ _id: id, companyId: req.companyId });
  if (!payroll) throw new AppError(404, 'Payroll record not found.');
  if (payroll.status === 'approved') {
    throw new AppError(409, 'Approved payroll is locked and cannot be edited.');
  }

  const worker = await Worker.findOne({
    _id: payroll.workerId,
    companyId: req.companyId,
  });
  if (!worker) throw new AppError(404, 'Linked worker not found.');

  const oldValue = summarizePayrollForAudit(payroll);
  const policy = getPayrollPolicy(req.company);
  const attendanceRecords = await Attendance.find({
    companyId: req.companyId,
    workerId: worker._id,
    date: { $regex: `^${payroll.month}-` },
  });

  const calc = calculatePayrollForWorker({
    worker,
    monthStr: payroll.month,
    attendanceRecords,
    policy,
    paidLeaveOverride: paidLeaveDays,
  });

  const advData = await getEligiblePaidAdvancesForPayroll({
    companyId: req.companyId,
    workerId: worker._id,
    month: payroll.month,
    currentPayrollId: payroll._id,
  });

  Object.assign(payroll, calc);
  payroll.advancePaymentIds = advData.advancePaymentIds;
  payroll.advanceDeductionDetails = advData.advanceDeductionDetails;
  payroll.totalAdvancePaid = advData.totalAdvancePaid;
  payroll.lastCalculatedAt = new Date();
  recomputeAdjustmentTotals(payroll);
  await payroll.save();

  await createAudit({
    companyId: req.companyId,
    entityId: payroll._id,
    action: 'payroll_recalculate',
    user: req.user,
    reason,
    oldValue,
    newValue: summarizePayrollForAudit(payroll),
  });

  await payroll.populate('adjustments.addedBy', 'name');
  return res.json({
    message: 'Paid leave updated and payroll recalculated.',
    payroll: serializePayroll(payroll, { includeBreakdown: true }),
  });
}

// --- Admin: Add Bonus / Deduction on DRAFT ---
export async function addAdjustment(req, res) {
  const { id } = req.params;
  const { type, amount, reason } = req.validatedBody;
  assertValidObjectId(id);

  const payroll = await Payroll.findOne({ _id: id, companyId: req.companyId });
  if (!payroll) throw new AppError(404, 'Payroll record not found.');
  if (payroll.status === 'approved') {
    throw new AppError(
      409,
      'Approved payroll is locked. Bonuses and deductions cannot be added.'
    );
  }

  const roundedAmt = roundMoney(amount);
  const oldValue = summarizePayrollForAudit(payroll);

  payroll.adjustments.push({
    type,
    amount: roundedAmt,
    reason,
    addedBy: req.user._id,
  });
  recomputeAdjustmentTotals(payroll);

  if (payroll.netPay < 0) {
    throw new AppError(
      400,
      'Deduction exceeds payable amount and would make net pay negative.'
    );
  }

  await payroll.save();
  await createAudit({
    companyId: req.companyId,
    entityId: payroll._id,
    action: 'payroll_adjustment_add',
    user: req.user,
    reason: `Added ${type} (${roundedAmt}): ${reason}`,
    oldValue,
    newValue: summarizePayrollForAudit(payroll),
  });

  await payroll.populate('adjustments.addedBy', 'name');
  return res.status(201).json({
    message: `${type === 'bonus' ? 'Bonus' : 'Deduction'} added.`,
    payroll: serializePayroll(payroll, { includeBreakdown: true }),
  });
}

// --- Admin: Remove Bonus / Deduction from DRAFT ---
export async function removeAdjustment(req, res) {
  const { id, adjId } = req.params;
  assertValidObjectId(id);
  assertValidObjectId(adjId, 'adjustment ID');

  const payroll = await Payroll.findOne({ _id: id, companyId: req.companyId });
  if (!payroll) throw new AppError(404, 'Payroll record not found.');
  if (payroll.status === 'approved') {
    throw new AppError(
      409,
      'Approved payroll is locked. Adjustments cannot be removed.'
    );
  }

  const target = payroll.adjustments.id(adjId);
  if (!target) throw new AppError(404, 'Adjustment entry not found.');

  const oldValue = summarizePayrollForAudit(payroll);
  const removedSummary = `${target.type} ${target.amount} (${target.reason})`;
  target.deleteOne();
  recomputeAdjustmentTotals(payroll);
  await payroll.save();

  await createAudit({
    companyId: req.companyId,
    entityId: payroll._id,
    action: 'payroll_adjustment_remove',
    user: req.user,
    reason: `Removed ${removedSummary}`,
    oldValue,
    newValue: summarizePayrollForAudit(payroll),
  });

  await payroll.populate('adjustments.addedBy', 'name');
  return res.json({
    message: 'Adjustment removed.',
    payroll: serializePayroll(payroll, { includeBreakdown: true }),
  });
}

// --- Admin: Approve & Lock Payroll (only after month ends in Asia/Kolkata) ---
export async function approvePayroll(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const acknowledgeWarnings = Boolean(req.body?.acknowledgeWarnings);
  const policy = getPayrollPolicy(req.company);

  const payroll = await Payroll.findOne({ _id: id, companyId: req.companyId });
  if (!payroll) throw new AppError(404, 'Payroll record not found.');
  if (payroll.status === 'approved') {
    throw new AppError(409, 'This payroll record is already approved and locked.');
  }

  if (!hasMonthEnded(payroll.month, policy.timezone)) {
    const currentMonth = getCurrentMonthIST(new Date(), policy.timezone);
    throw new AppError(
      400,
      `Cannot approve payroll for ${payroll.month} yet. Wait until the month has ended in Asia/Kolkata (current month: ${currentMonth}). You can review this draft as Provisional.`
    );
  }

  const unmarkedCount = payroll.warnings?.unmarkedDates?.length || 0;
  const missingOutCount = payroll.warnings?.missingCheckOutDates?.length || 0;

  if ((unmarkedCount > 0 || missingOutCount > 0) && !acknowledgeWarnings) {
    throw new AppError(
      400,
      `Warnings found: ${unmarkedCount} unmarked day(s) and ${missingOutCount} missing check-out(s). Review and confirm to approve.`,
      {
        warnings: payroll.warnings,
        requiresAcknowledgement: true,
      }
    );
  }

  const oldValue = summarizePayrollForAudit(payroll);
  recomputeAdjustmentTotals(payroll);
  payroll.status = 'approved';
  payroll.approvedBy = req.user._id;
  payroll.approvedAt = new Date();
  payroll.amountPaid = roundMoney(payroll.amountPaid || 0);
  const approvePayState = computePaymentStatus(payroll.finalPayableSalary, payroll.amountPaid);
  payroll.balanceDue = approvePayState.balanceDue;
  payroll.paymentStatus = approvePayState.paymentStatus;
  await payroll.save();

  // Lock all deducted PAID advances so they can NEVER be deducted twice across payrolls.
  if (payroll.advancePaymentIds?.length > 0) {
    await AdvancePayment.updateMany(
      {
        _id: { $in: payroll.advancePaymentIds },
        companyId: req.companyId,
        status: 'PAID',
      },
      { $set: { deductedInPayrollId: payroll._id } }
    );
  }

  // If eligible paid advances exceeded this month's payable salary, carry the excess forward
  // into the next unapproved month so no advance is ever lost and pay never goes negative.
  let carriedForwardAdvance = null;
  if (payroll.advanceExcessCarryForward > 0) {
    const nextMonth = await findNextUnapprovedMonth({
      companyId: req.companyId,
      workerId: payroll.workerId,
      startAfterMonth: payroll.month,
    });

    carriedForwardAdvance = await AdvancePayment.create({
      companyId: req.companyId,
      workerId: payroll.workerId,
      projectId: payroll.projectId || null,
      siteId: payroll.siteId || null,
      amountRequested: payroll.advanceExcessCarryForward,
      amountApproved: payroll.advanceExcessCarryForward,
      amountPaid: payroll.advanceExcessCarryForward,
      reason: `Excess advance carried forward from ${payroll.month} payroll`,
      requestDate: new Date(),
      salaryMonth: nextMonth,
      status: 'PAID',
      approvedBy: req.user._id,
      approvedAt: new Date(),
      paymentDate: new Date(),
      paymentMethod: 'Carry Forward',
      transactionReference: `CF-${payroll.month}`,
      recordedBy: req.user._id,
      carriedForwardFromMonth: payroll.month,
      carriedForwardFromPayrollId: payroll._id,
    });

    await createAudit({
      companyId: req.companyId,
      entityType: 'advance_payment',
      entityId: carriedForwardAdvance._id,
      action: 'advance_carry_forward',
      user: req.user,
      reason: `Excess advance of ${payroll.advanceExcessCarryForward} carried forward from ${payroll.month} to ${nextMonth}`,
      oldValue: null,
      newValue: {
        amountPaid: carriedForwardAdvance.amountPaid,
        salaryMonth: nextMonth,
        carriedForwardFromMonth: payroll.month,
        carriedForwardFromPayrollId: payroll._id,
      },
    });
  }

  await createAudit({
    companyId: req.companyId,
    entityId: payroll._id,
    action: 'payroll_approve',
    user: req.user,
    reason: acknowledgeWarnings
      ? `Approved with acknowledged warnings (${unmarkedCount} unmarked, ${missingOutCount} missing check-out)`
      : 'Approved and locked payroll',
    oldValue,
    newValue: summarizePayrollForAudit(payroll),
    metadata: carriedForwardAdvance
      ? {
          carriedForwardAdvanceId: carriedForwardAdvance._id,
          carriedForwardAmount: carriedForwardAdvance.amountPaid,
          carriedForwardToMonth: carriedForwardAdvance.salaryMonth,
        }
      : {},
  });

  await payroll.populate('approvedBy', 'name');
  await payroll.populate('adjustments.addedBy', 'name');

  await notifyWorkerPayrollApproved({
    companyId: req.companyId,
    workerId: payroll.workerId,
    month: payroll.month,
  });

  return res.json({
    message: carriedForwardAdvance
      ? `Payroll approved and locked. Excess advance of ₹${carriedForwardAdvance.amountPaid.toFixed(2)} was carried forward to ${carriedForwardAdvance.salaryMonth}.`
      : 'Payroll approved and locked. Salary slip is now available to the worker.',
    payroll: serializePayroll(payroll, { includeBreakdown: true, timeZone: policy.timezone }),
  });
}

// --- Admin: Reopen Approved Payroll back to Draft (requires reason + audit log) ---
export async function reopenPayroll(req, res) {
  const { id } = req.params;
  const { reason } = req.validatedBody;
  assertValidObjectId(id);

  const policy = getPayrollPolicy(req.company);
  const payroll = await Payroll.findOne({ _id: id, companyId: req.companyId });
  if (!payroll) throw new AppError(404, 'Payroll record not found.');
  if (payroll.status !== 'approved') {
    throw new AppError(400, 'Only an approved payroll record can be reopened.');
  }

  // Block reopening if any active salary payment exists for this payroll.
  const activePaymentCount = await Transaction.countDocuments({
    companyId: req.companyId,
    payrollId: payroll._id,
    type: 'salary_payment',
    status: 'completed',
  });
  if ((payroll.amountPaid || 0) > 0 || activePaymentCount > 0) {
    throw new AppError(
      409,
      'Cannot reopen payroll because salary payment(s) have already been recorded. Reverse all active salary payments first.'
    );
  }

  // If this payroll generated an excess carry-forward advance, ensure it hasn't been locked in a later approved payroll.
  const spawnedCarryForwards = await AdvancePayment.find({
    companyId: req.companyId,
    carriedForwardFromPayrollId: payroll._id,
  });
  const alreadyDeductedCf = spawnedCarryForwards.find((cf) => cf.deductedInPayrollId);
  if (alreadyDeductedCf) {
    throw new AppError(
      409,
      `Cannot reopen payroll because its carried-forward excess advance (${alreadyDeductedCf.salaryMonth}) has already been deducted in a later approved payroll.`
    );
  }
  if (spawnedCarryForwards.length > 0) {
    await AdvancePayment.deleteMany({
      _id: { $in: spawnedCarryForwards.map((cf) => cf._id) },
      companyId: req.companyId,
    });
  }

  const oldValue = summarizePayrollForAudit(payroll);
  payroll.status = 'draft';
  payroll.approvedBy = null;
  payroll.approvedAt = null;
  payroll.amountPaid = 0;
  const reopenPayState = computePaymentStatus(payroll.finalPayableSalary ?? payroll.netPay ?? 0, 0);
  payroll.balanceDue = reopenPayState.balanceDue;
  payroll.paymentStatus = reopenPayState.paymentStatus;
  await payroll.save();

  // Release advance locks belonging ONLY to this reopened payroll so recalculation stays accurate.
  await AdvancePayment.updateMany(
    {
      companyId: req.companyId,
      deductedInPayrollId: payroll._id,
    },
    { $set: { deductedInPayrollId: null } }
  );

  await createAudit({
    companyId: req.companyId,
    entityId: payroll._id,
    action: 'payroll_reopen',
    user: req.user,
    reason,
    oldValue,
    newValue: summarizePayrollForAudit(payroll),
  });

  const latestMap = await getLatestAttendanceMap(req.companyId, [payroll]);
  await payroll.populate('adjustments.addedBy', 'name');
  return res.json({
    message: `Payroll for ${payroll.workerSnapshot?.name} (${payroll.month}) reopened to Draft.`,
    payroll: serializePayroll(payroll, {
      includeBreakdown: true,
      timeZone: policy.timezone,
      latestAttendanceAt:
        latestMap.get(`${payroll.workerId}:${payroll.month}`) || null,
    }),
  });
}

// --- Admin: Payroll Audit Logs ---
export async function getPayrollAuditLogs(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const payroll = await Payroll.findOne({ _id: id, companyId: req.companyId });
  if (!payroll) throw new AppError(404, 'Payroll record not found.');

  const logs = await AuditLog.find({
    companyId: req.companyId,
    entityType: 'payroll',
    entityId: payroll._id,
  })
    .populate('performedBy', 'name email role')
    .sort({ createdAt: -1 });

  return res.json({
    count: logs.length,
    logs: logs.map((l) => ({
      id: l._id,
      action: l.action,
      reason: l.reason,
      oldValue: l.oldValue,
      newValue: l.newValue,
      performedBy: l.performedBy
        ? { id: l.performedBy._id, name: l.performedBy.name, email: l.performedBy.email }
        : null,
      createdAt: l.createdAt,
    })),
  });
}

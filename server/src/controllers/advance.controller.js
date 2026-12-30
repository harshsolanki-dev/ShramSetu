import mongoose from 'mongoose';
import AdvancePayment, {
  ADVANCE_STATUSES,
} from '../models/advancePayment.model.js';
import AuditLog from '../models/auditLog.model.js';
import Payroll from '../models/payroll.model.js';
import Worker from '../models/worker.model.js';
import {
  notifyAdminsAdvanceRequested,
  notifyWorkerAdvanceDecision,
} from '../services/notification.service.js';
import { AppError } from '../utils/errors.js';
import {
  findNextUnapprovedMonth,
  getWorkerAdvanceBalance,
} from '../utils/advance.js';
import { getCurrentMonthIST, getPayrollPolicy, roundMoney } from '../utils/payroll.js';

function assertValidObjectId(id, label = 'advance ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

function serializeAdvance(adv, balance = null) {
  const workerObj =
    adv.workerId && typeof adv.workerId === 'object' && adv.workerId._id
      ? adv.workerId
      : null;
  const projectObj =
    adv.projectId && typeof adv.projectId === 'object' && adv.projectId._id
      ? adv.projectId
      : null;
  const siteObj =
    adv.siteId && typeof adv.siteId === 'object' && adv.siteId._id
      ? adv.siteId
      : null;
  const approvedByObj =
    adv.approvedBy && typeof adv.approvedBy === 'object' && adv.approvedBy._id
      ? adv.approvedBy
      : null;
  const recordedByObj =
    adv.recordedBy && typeof adv.recordedBy === 'object' && adv.recordedBy._id
      ? adv.recordedBy
      : null;

  return {
    id: adv._id,
    companyId: adv.companyId,
    workerId: workerObj ? workerObj._id : adv.workerId,
    worker: workerObj
      ? {
          id: workerObj._id,
          name: workerObj.name,
          workerCode: workerObj.workerCode,
          designation: workerObj.designation,
          workerType: workerObj.workerType,
        }
      : null,
    projectId: projectObj ? projectObj._id : adv.projectId,
    project: projectObj
      ? { id: projectObj._id, name: projectObj.name, code: projectObj.code }
      : null,
    siteId: siteObj ? siteObj._id : adv.siteId,
    site: siteObj
      ? { id: siteObj._id, name: siteObj.name, code: siteObj.code }
      : null,
    amountRequested: roundMoney(adv.amountRequested),
    amountApproved:
      adv.amountApproved !== null && adv.amountApproved !== undefined
        ? roundMoney(adv.amountApproved)
        : null,
    amountPaid: roundMoney(adv.amountPaid || 0),
    reason: adv.reason || '',
    requestDate: adv.requestDate,
    salaryMonth: adv.salaryMonth,
    status: adv.status,
    approvedBy: approvedByObj
      ? { id: approvedByObj._id, name: approvedByObj.name }
      : null,
    approvedAt: adv.approvedAt,
    rejectionReason: adv.rejectionReason || '',
    rejectedAt: adv.rejectedAt,
    overrideApproved: Boolean(adv.overrideApproved),
    overrideReason: adv.overrideReason || '',
    paymentDate: adv.paymentDate,
    paymentMethod: adv.paymentMethod || null,
    transactionReference: adv.transactionReference || '',
    recordedBy: recordedByObj
      ? { id: recordedByObj._id, name: recordedByObj.name }
      : null,
    deductedInPayrollId: adv.deductedInPayrollId || null,
    paidAfterPayrollApproval: Boolean(adv.paidAfterPayrollApproval),
    carriedForwardFromMonth: adv.carriedForwardFromMonth || null,
    carriedForwardFromPayrollId: adv.carriedForwardFromPayrollId || null,
    ...(balance ? { balance } : {}),
    createdAt: adv.createdAt,
    updatedAt: adv.updatedAt,
  };
}

const advancePopulate = [
  { path: 'workerId', select: 'name workerCode designation workerType assignedSiteId' },
  { path: 'projectId', select: 'name code' },
  { path: 'siteId', select: 'name code' },
  { path: 'approvedBy', select: 'name email' },
  { path: 'recordedBy', select: 'name email' },
];

async function writeAudit({ companyId, entityId, action, user, reason, oldValue = null, newValue, metadata = {} }) {
  return AuditLog.create({
    companyId,
    entityType: 'advance_payment',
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

// --- WORKER: View own Salary & Advance dashboard data ---
export async function getMyAdvances(req, res) {
  const policy = getPayrollPolicy(req.company);
  const currentMonth = getCurrentMonthIST(new Date(), policy.timezone);
  const monthParam = req.query.month ? String(req.query.month) : currentMonth;

  if (!/^\d{4}-\d{2}$/.test(monthParam)) {
    throw new AppError(400, 'Month must be in YYYY-MM format.');
  }

  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  });
  if (!worker) {
    throw new AppError(
      404,
      'No worker profile is linked to your account yet. Please contact your company admin.'
    );
  }

  const [balance, monthAdvances, allAdvances, approvedSlips] = await Promise.all([
    getWorkerAdvanceBalance({
      companyId: req.companyId,
      company: req.company,
      worker,
      salaryMonth: monthParam,
    }),
    AdvancePayment.find({
      companyId: req.companyId,
      workerId: worker._id,
      salaryMonth: monthParam,
    })
      .populate(advancePopulate)
      .sort({ requestDate: -1, createdAt: -1 }),
    AdvancePayment.find({
      companyId: req.companyId,
      workerId: worker._id,
    })
      .populate(advancePopulate)
      .sort({ requestDate: -1, createdAt: -1 })
      .limit(50),
    Payroll.find({
      companyId: req.companyId,
      workerId: worker._id,
      status: 'approved',
    }).sort({ month: -1 }),
  ]);

  return res.json({
    currentMonth,
    selectedMonth: monthParam,
    worker: {
      id: worker._id,
      name: worker.name,
      workerCode: worker.workerCode,
      workerType: worker.workerType,
    },
    balance,
    pendingRequests: monthAdvances
      .filter((a) => a.status === 'PENDING')
      .map((a) => serializeAdvance(a)),
    monthHistory: monthAdvances.map((a) => serializeAdvance(a)),
    history: allAdvances.map((a) => serializeAdvance(a)),
    approvedSlips: approvedSlips.map((p) => {
      const finalPayable = p.finalPayableSalary ?? p.netPay ?? 0;
      const paid = p.amountPaid || 0;
      return {
        id: p._id,
        month: p.month,
        grossPay: p.grossPay,
        bonusTotal: p.bonusTotal,
        deductionTotal: p.deductionTotal,
        totalAdvancePaid: p.totalAdvancePaid || 0,
        advanceExcessCarryForward: p.advanceExcessCarryForward || 0,
        finalPayableSalary: finalPayable,
        amountPaid: paid,
        balanceDue: p.balanceDue ?? roundMoney(Math.max(0, finalPayable - paid)),
        paymentStatus: p.paymentStatus || (finalPayable <= 0 || paid >= finalPayable ? 'paid' : paid > 0 ? 'partly_paid' : 'unpaid'),
        status: p.status,
        approvedAt: p.approvedAt,
      };
    }),
  });
}

// --- WORKER: Request Advance ---
export async function requestAdvance(req, res) {
  const { amountRequested, reason } = req.validatedBody;
  const roundedAmount = roundMoney(amountRequested);

  const policy = getPayrollPolicy(req.company);
  const salaryMonth = getCurrentMonthIST(new Date(), policy.timezone);

  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  }).populate('assignedSiteId', 'projectId');

  if (!worker) {
    throw new AppError(
      404,
      'No worker profile is linked to your account yet. Contact your company admin.'
    );
  }
  if (worker.status !== 'active') {
    throw new AppError(403, 'Inactive workers cannot request salary advances.');
  }

  // Prevent duplicate identical pending request within same salary month
  const dupPending = await AdvancePayment.findOne({
    companyId: req.companyId,
    workerId: worker._id,
    salaryMonth,
    status: 'PENDING',
    amountRequested: roundedAmount,
  });
  if (dupPending) {
    throw new AppError(
      409,
      `You already have a pending advance request for ₹${roundedAmount.toLocaleString('en-IN')} this month.`
    );
  }

  // Server-side salary balance validation
  const balance = await getWorkerAdvanceBalance({
    companyId: req.companyId,
    company: req.company,
    worker,
    salaryMonth,
  });

  if (roundedAmount > balance.availableBalance) {
    throw new AppError(
      400,
      `Requested advance (₹${roundedAmount.toLocaleString('en-IN')}) exceeds your available earned balance (₹${balance.availableBalance.toLocaleString('en-IN')}) for ${salaryMonth}.`
    );
  }

  const projectId = worker.assignedSiteId?.projectId || null;
  const siteId = worker.assignedSiteId?._id || worker.assignedSiteId || null;

  const advance = await AdvancePayment.create({
    companyId: req.companyId,
    workerId: worker._id,
    projectId,
    siteId,
    amountRequested: roundedAmount,
    reason: reason || '',
    requestDate: new Date(),
    salaryMonth,
    status: 'PENDING',
    requestedByUserId: req.user._id,
  });

  await writeAudit({
    companyId: req.companyId,
    entityId: advance._id,
    action: 'advance_request',
    user: req.user,
    reason: reason || `Requested advance of INR ${roundedAmount} for ${salaryMonth}`,
    oldValue: null,
    newValue: {
      status: 'PENDING',
      amountRequested: roundedAmount,
      salaryMonth,
      availableBalanceAtRequest: balance.availableBalance,
    },
    metadata: { workerId: String(worker._id), workerName: worker.name, salaryMonth },
  });

  await advance.populate(advancePopulate);

  await notifyAdminsAdvanceRequested({
    companyId: req.companyId,
    workerName: worker.name,
    amountRequested: roundedAmount,
    salaryMonth,
  });

  return res.status(201).json({
    message: `Advance request for ₹${roundedAmount.toLocaleString('en-IN')} submitted for approval.`,
    advance: serializeAdvance(advance, balance),
  });
}

// --- ADMIN: List all advances with search, filters, totals & available balances ---
export async function listAdvances(req, res) {
  const filter = { companyId: req.companyId };

  if (req.query.salaryMonth) {
    const m = String(req.query.salaryMonth);
    if (!/^\d{4}-\d{2}$/.test(m)) {
      throw new AppError(400, 'salaryMonth must be in YYYY-MM format.');
    }
    filter.salaryMonth = m;
  }

  if (req.query.status) {
    const s = String(req.query.status).toUpperCase();
    if (!ADVANCE_STATUSES.includes(s)) {
      throw new AppError(400, 'Status must be PENDING, APPROVED, REJECTED, or PAID.');
    }
    filter.status = s;
  }

  if (req.query.projectId) {
    assertValidObjectId(String(req.query.projectId), 'project ID');
    filter.projectId = req.query.projectId;
  }

  if (req.query.workerId) {
    assertValidObjectId(String(req.query.workerId), 'worker ID');
    filter.workerId = req.query.workerId;
  }

  if (req.query.search) {
    const raw = String(req.query.search).trim();
    if (raw) {
      const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      const matchingWorkers = await Worker.find({
        companyId: req.companyId,
        $or: [{ name: regex }, { workerCode: regex }],
      }).select('_id');
      filter.workerId = { $in: matchingWorkers.map((w) => w._id) };
    }
  }

  const advances = await AdvancePayment.find(filter)
    .populate(advancePopulate)
    .sort({ createdAt: -1 });

  // Cache available balance per (workerId, salaryMonth)
  const balanceCache = new Map();
  const serialized = [];
  const totals = {
    count: advances.length,
    totalRequested: 0,
    totalPending: 0,
    totalApproved: 0,
    totalPaid: 0,
  };

  for (const adv of advances) {
    const workerIdStr = String(adv.workerId?._id || adv.workerId);
    const cacheKey = `${workerIdStr}:${adv.salaryMonth}`;
    let balance = balanceCache.get(cacheKey);
    if (!balance && adv.workerId?._id) {
      const fullWorker = await Worker.findOne({
        _id: adv.workerId._id,
        companyId: req.companyId,
      });
      if (fullWorker) {
        balance = await getWorkerAdvanceBalance({
          companyId: req.companyId,
          company: req.company,
          worker: fullWorker,
          salaryMonth: adv.salaryMonth,
          excludeAdvanceId: adv.status === 'PENDING' ? adv._id : null,
        });
        balanceCache.set(cacheKey, balance);
      }
    }

    if (adv.status !== 'REJECTED') totals.totalRequested += Number(adv.amountRequested || 0);
    if (adv.status === 'PENDING') totals.totalPending += Number(adv.amountRequested || 0);
    if (adv.status === 'APPROVED') totals.totalApproved += Number(adv.amountApproved ?? adv.amountRequested ?? 0);
    if (adv.status === 'PAID') totals.totalPaid += Number(adv.amountPaid || 0);

    serialized.push(serializeAdvance(adv, balance));
  }

  totals.totalRequested = roundMoney(totals.totalRequested);
  totals.totalPending = roundMoney(totals.totalPending);
  totals.totalApproved = roundMoney(totals.totalApproved);
  totals.totalPaid = roundMoney(totals.totalPaid);

  return res.json({ count: serialized.length, totals, advances: serialized });
}

// --- View Single Advance (Admin: any in company; Worker: own only; Site Manager: blocked) ---
export async function getAdvanceById(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const advance = await AdvancePayment.findOne({
    _id: id,
    companyId: req.companyId,
  }).populate(advancePopulate);

  if (!advance) {
    throw new AppError(404, 'Advance request not found.');
  }

  if (req.user.role === 'worker') {
    const worker = await Worker.findOne({
      companyId: req.companyId,
      userId: req.user._id,
    }).select('_id');
    const advWorkerId = String(advance.workerId?._id || advance.workerId);
    if (!worker || advWorkerId !== String(worker._id)) {
      throw new AppError(403, 'Access denied. You can only view your own advance requests.');
    }
  }

  return res.json({ advance: serializeAdvance(advance) });
}

// --- ADMIN: Approve Advance (with server-side balance validation + auditable override) ---
export async function approveAdvance(req, res) {
  const { id } = req.params;
  const { amountApproved, allowOverride, overrideReason } = req.validatedBody;
  assertValidObjectId(id);

  const existing = await AdvancePayment.findOne({
    _id: id,
    companyId: req.companyId,
  });
  if (!existing) throw new AppError(404, 'Advance request not found.');
  if (existing.status !== 'PENDING') {
    throw new AppError(
      409,
      `Cannot approve an advance with status "${existing.status}". Only PENDING requests can be approved.`
    );
  }

  const worker = await Worker.findOne({
    _id: existing.workerId,
    companyId: req.companyId,
  });
  if (!worker) throw new AppError(404, 'Linked worker not found.');

  const approvedAmt = roundMoney(amountApproved ?? existing.amountRequested);
  const balance = await getWorkerAdvanceBalance({
    companyId: req.companyId,
    company: req.company,
    worker,
    salaryMonth: existing.salaryMonth,
    excludeAdvanceId: existing._id,
  });

  let overrideUsed = false;
  if (approvedAmt > balance.availableBalance) {
    if (!allowOverride) {
      throw new AppError(
        400,
        `Approved amount (₹${approvedAmt.toLocaleString('en-IN')}) exceeds available salary balance (₹${balance.availableBalance.toLocaleString('en-IN')}). Authorize an exception with a reason to override.`,
        {
          availableBalance: balance.availableBalance,
          requiresOverride: true,
        }
      );
    }
    if (!overrideReason || overrideReason.trim().length < 3) {
      throw new AppError(
        400,
        'An override reason (at least 3 characters) is required when exceeding available salary balance.'
      );
    }
    overrideUsed = true;
  }

  // Atomic conditional update prevents race-condition double approvals
  const updated = await AdvancePayment.findOneAndUpdate(
    { _id: id, companyId: req.companyId, status: 'PENDING' },
    {
      $set: {
        status: 'APPROVED',
        amountApproved: approvedAmt,
        approvedBy: req.user._id,
        approvedAt: new Date(),
        overrideApproved: overrideUsed,
        overrideReason: overrideUsed ? overrideReason.trim() : '',
      },
    },
    { returnDocument: 'after' }
  ).populate(advancePopulate);

  if (!updated) {
    throw new AppError(409, 'This advance request was already processed by another action.');
  }

  await writeAudit({
    companyId: req.companyId,
    entityId: updated._id,
    action: overrideUsed ? 'advance_override' : 'advance_approve',
    user: req.user,
    reason: overrideUsed
      ? `Approved with balance override: ${overrideReason.trim()}`
      : `Approved advance of INR ${approvedAmt}`,
    oldValue: { status: 'PENDING', amountRequested: existing.amountRequested },
    newValue: {
      status: 'APPROVED',
      amountApproved: approvedAmt,
      availableBalanceBefore: balance.availableBalance,
      overrideApproved: overrideUsed,
    },
  });

  await notifyWorkerAdvanceDecision({
    companyId: req.companyId,
    workerId: updated.workerId?._id || updated.workerId,
    approved: true,
    amount: approvedAmt,
  });

  return res.json({
    message: overrideUsed
      ? `Advance approved with override (₹${approvedAmt.toLocaleString('en-IN')}). Remember to record payment when disbursed.`
      : `Advance approved (₹${approvedAmt.toLocaleString('en-IN')}). It will NOT be deducted from payroll until payment is recorded.`,
    advance: serializeAdvance(updated, balance),
  });
}

// --- ADMIN: Reject Advance ---
export async function rejectAdvance(req, res) {
  const { id } = req.params;
  const { rejectionReason } = req.validatedBody;
  assertValidObjectId(id);

  const updated = await AdvancePayment.findOneAndUpdate(
    { _id: id, companyId: req.companyId, status: 'PENDING' },
    {
      $set: {
        status: 'REJECTED',
        rejectionReason,
        rejectedBy: req.user._id,
        rejectedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  ).populate(advancePopulate);

  if (!updated) {
    const check = await AdvancePayment.findOne({ _id: id, companyId: req.companyId });
    if (!check) throw new AppError(404, 'Advance request not found.');
    throw new AppError(
      409,
      `Cannot reject an advance with status "${check.status}".`
    );
  }

  await writeAudit({
    companyId: req.companyId,
    entityId: updated._id,
    action: 'advance_reject',
    user: req.user,
    reason: rejectionReason,
    oldValue: { status: 'PENDING', amountRequested: updated.amountRequested },
    newValue: { status: 'REJECTED', rejectionReason },
  });

  await notifyWorkerAdvanceDecision({
    companyId: req.companyId,
    workerId: updated.workerId?._id || updated.workerId,
    approved: false,
    reason: rejectionReason,
  });

  return res.json({
    message: 'Advance request rejected.',
    advance: serializeAdvance(updated),
  });
}

// --- ADMIN: Record Actual Advance Payment (marks status = PAID) ---
export async function recordAdvancePayment(req, res) {
  const { id } = req.params;
  const { amountPaid, paymentDate, paymentMethod, transactionReference } =
    req.validatedBody;
  assertValidObjectId(id);

  const roundedPaid = roundMoney(amountPaid);
  const existing = await AdvancePayment.findOne({
    _id: id,
    companyId: req.companyId,
  });
  if (!existing) throw new AppError(404, 'Advance request not found.');
  if (existing.status === 'PAID') {
    throw new AppError(409, 'Payment has already been recorded for this advance.');
  }
  if (existing.status !== 'APPROVED') {
    throw new AppError(
      400,
      `Only APPROVED advances can be marked as paid (current status: ${existing.status}).`
    );
  }

  const maxApproved = roundMoney(existing.amountApproved ?? existing.amountRequested);
  if (roundedPaid > maxApproved) {
    throw new AppError(
      400,
      `Paid amount (₹${roundedPaid.toLocaleString('en-IN')}) cannot exceed approved amount (₹${maxApproved.toLocaleString('en-IN')}).`
    );
  }

  // Check if an APPROVED payroll already exists for this worker & salary month.
  // Never lose an advance AND never silently modify an approved payroll:
  // carry it forward to the next unapproved month!
  const approvedPayroll = await Payroll.findOne({
    companyId: req.companyId,
    workerId: existing.workerId,
    month: existing.salaryMonth,
    status: 'approved',
  }).select('_id');

  let targetSalaryMonth = existing.salaryMonth;
  let carriedForwardFromMonth = existing.carriedForwardFromMonth || null;

  if (approvedPayroll) {
    carriedForwardFromMonth = existing.salaryMonth;
    targetSalaryMonth = await findNextUnapprovedMonth({
      companyId: req.companyId,
      workerId: existing.workerId,
      startAfterMonth: existing.salaryMonth,
    });
  }

  const updated = await AdvancePayment.findOneAndUpdate(
    { _id: id, companyId: req.companyId, status: 'APPROVED' },
    {
      $set: {
        status: 'PAID',
        amountPaid: roundedPaid,
        paymentDate: new Date(paymentDate),
        paymentMethod,
        transactionReference: transactionReference || '',
        recordedBy: req.user._id,
        paidAfterPayrollApproval: Boolean(approvedPayroll),
        salaryMonth: targetSalaryMonth,
        carriedForwardFromMonth,
      },
    },
    { returnDocument: 'after' }
  ).populate(advancePopulate);

  if (!updated) {
    throw new AppError(409, 'This advance payment was already recorded.');
  }

  await writeAudit({
    companyId: req.companyId,
    entityId: updated._id,
    action: approvedPayroll ? 'advance_carry_forward' : 'advance_pay',
    user: req.user,
    reason: approvedPayroll
      ? `Recorded payment of INR ${roundedPaid} (${paymentMethod}) after ${carriedForwardFromMonth} payroll approval — carried forward to ${targetSalaryMonth}`
      : `Recorded payment of INR ${roundedPaid} (${paymentMethod})`,
    oldValue: { status: 'APPROVED', amountPaid: 0, salaryMonth: existing.salaryMonth },
    newValue: {
      status: 'PAID',
      amountPaid: roundedPaid,
      paymentDate,
      paymentMethod,
      transactionReference: transactionReference || '',
      salaryMonth: targetSalaryMonth,
      carriedForwardFromMonth,
      paidAfterPayrollApproval: Boolean(approvedPayroll),
    },
  });

  return res.json({
    message: approvedPayroll
      ? `Payment recorded (₹${roundedPaid.toLocaleString('en-IN')}). Because ${carriedForwardFromMonth} payroll is already approved, this advance was carried forward to ${targetSalaryMonth}.`
      : `Advance payment of ₹${roundedPaid.toLocaleString('en-IN')} recorded and marked PAID. Draft payrolls for ${targetSalaryMonth} can now be recalculated to deduct it.`,
    advance: serializeAdvance(updated),
    paidAfterPayrollApproval: Boolean(approvedPayroll),
    carriedForwardToMonth: approvedPayroll ? targetSalaryMonth : null,
  });
}

// --- ADMIN: Audit logs for an advance request ---
export async function getAdvanceAuditLogs(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const advance = await AdvancePayment.findOne({ _id: id, companyId: req.companyId });
  if (!advance) throw new AppError(404, 'Advance request not found.');

  const logs = await AuditLog.find({
    companyId: req.companyId,
    entityType: 'advance_payment',
    entityId: advance._id,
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

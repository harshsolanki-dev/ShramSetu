import mongoose from 'mongoose';
import AuditLog from '../models/auditLog.model.js';
import Payroll from '../models/payroll.model.js';
import Transaction from '../models/transaction.model.js';
import Worker from '../models/worker.model.js';
import { notifyWorkerPaymentRecorded } from '../services/notification.service.js';
import { AppError } from '../utils/errors.js';
import { roundMoney } from '../utils/payroll.js';

function assertValidObjectId(id, label = 'ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

export function computePaymentStatus(finalPayableSalary, amountPaid) {
  const payable = roundMoney(finalPayableSalary);
  const paid = roundMoney(amountPaid);
  const balanceDue = roundMoney(Math.max(0, payable - paid));

  let paymentStatus = 'unpaid';
  if (payable <= 0 || balanceDue <= 0) {
    paymentStatus = 'paid';
  } else if (paid > 0) {
    paymentStatus = 'partly_paid';
  }
  return { amountPaid: paid, balanceDue, paymentStatus };
}

function serializeTransaction(tx) {
  const workerObj =
    tx.workerId && typeof tx.workerId === 'object' && tx.workerId._id
      ? tx.workerId
      : null;
  const payrollObj =
    tx.payrollId && typeof tx.payrollId === 'object' && tx.payrollId._id
      ? tx.payrollId
      : null;
  const recordedByObj =
    tx.recordedBy && typeof tx.recordedBy === 'object' && tx.recordedBy._id
      ? tx.recordedBy
      : null;
  const reversedByObj =
    tx.reversedBy && typeof tx.reversedBy === 'object' && tx.reversedBy._id
      ? tx.reversedBy
      : null;

  return {
    id: tx._id,
    companyId: tx.companyId,
    workerId: workerObj ? workerObj._id : tx.workerId,
    worker: workerObj
      ? {
          id: workerObj._id,
          name: workerObj.name,
          workerCode: workerObj.workerCode,
          designation: workerObj.designation,
        }
      : null,
    payrollId: payrollObj ? payrollObj._id : tx.payrollId,
    payroll: payrollObj
      ? {
          id: payrollObj._id,
          month: payrollObj.month,
          finalPayableSalary: payrollObj.finalPayableSalary ?? payrollObj.netPay,
          amountPaid: payrollObj.amountPaid || 0,
          balanceDue: payrollObj.balanceDue ?? 0,
          paymentStatus: payrollObj.paymentStatus || 'unpaid',
        }
      : null,
    salaryMonth: tx.salaryMonth || payrollObj?.month || '',
    type: tx.type,
    amount: roundMoney(tx.amount),
    paymentMethod: tx.paymentMethod,
    referenceNumber: tx.referenceNumber || '',
    transactionDate: tx.transactionDate,
    notes: tx.notes || '',
    status: tx.status,
    reversedAt: tx.reversedAt,
    reversedBy: reversedByObj
      ? { id: reversedByObj._id, name: reversedByObj.name }
      : null,
    reversalReason: tx.reversalReason || '',
    reversalTransactionId: tx.reversalTransactionId || null,
    reversesTransactionId: tx.reversesTransactionId || null,
    recordedBy: recordedByObj
      ? { id: recordedByObj._id, name: recordedByObj.name }
      : null,
    createdAt: tx.createdAt,
  };
}

const txPopulate = [
  { path: 'workerId', select: 'name workerCode designation' },
  {
    path: 'payrollId',
    select: 'month finalPayableSalary netPay amountPaid balanceDue paymentStatus',
  },
  { path: 'recordedBy', select: 'name email' },
  { path: 'reversedBy', select: 'name email' },
];

// --- ADMIN: Record Full or Partial Salary Payment ---
export async function recordSalaryPayment(req, res) {
  const {
    payrollId,
    amount,
    paymentDate,
    paymentMethod,
    referenceNumber,
    notes,
    idempotencyKey,
  } = req.validatedBody;
  assertValidObjectId(payrollId, 'payroll ID');

  const roundedAmount = roundMoney(amount);
  const payroll = await Payroll.findOne({
    _id: payrollId,
    companyId: req.companyId,
  });

  if (!payroll) throw new AppError(404, 'Payroll record not found.');
  if (payroll.status !== 'approved') {
    throw new AppError(
      400,
      'Only APPROVED payroll records can be paid. Approve this payroll first.'
    );
  }

  // Idempotency key guard (prevents double-click / duplicate submission)
  if (idempotencyKey) {
    const existingByKey = await Transaction.findOne({
      companyId: req.companyId,
      idempotencyKey,
    });
    if (existingByKey) {
      throw new AppError(409, 'Duplicate payment submission detected (already recorded).');
    }
  }

  // Recent identical submission guard (within 60 seconds)
  const sixtySecAgo = new Date(Date.now() - 60 * 1000);
  const recentDup = await Transaction.findOne({
    companyId: req.companyId,
    payrollId: payroll._id,
    type: 'salary_payment',
    status: 'completed',
    amount: roundedAmount,
    paymentMethod,
    referenceNumber: referenceNumber || '',
    createdAt: { $gte: sixtySecAgo },
  });
  if (recentDup) {
    throw new AppError(
      409,
      'Duplicate payment submission detected. Wait a moment or use a unique reference number.'
    );
  }

  const finalPayable = roundMoney(payroll.finalPayableSalary ?? payroll.netPay);
  const currentPaid = roundMoney(payroll.amountPaid || 0);
  const currentBalance = roundMoney(Math.max(0, finalPayable - currentPaid));

  if (currentBalance <= 0) {
    throw new AppError(409, 'This payroll is already fully paid (balance ₹0.00).');
  }
  if (roundedAmount > currentBalance) {
    throw new AppError(
      400,
      `Payment amount (₹${roundedAmount.toLocaleString('en-IN')}) exceeds remaining balance (₹${currentBalance.toLocaleString('en-IN')}). Overpayment is not allowed.`
    );
  }

  // Atomic guard against concurrent overpayment
  const nextPaid = roundMoney(currentPaid + roundedAmount);
  const nextStats = computePaymentStatus(finalPayable, nextPaid);

  const updatedPayroll = await Payroll.findOneAndUpdate(
    {
      _id: payroll._id,
      companyId: req.companyId,
      status: 'approved',
      amountPaid: currentPaid,
    },
    {
      $set: {
        amountPaid: nextStats.amountPaid,
        balanceDue: nextStats.balanceDue,
        paymentStatus: nextStats.paymentStatus,
      },
    },
    { returnDocument: 'after' }
  );

  if (!updatedPayroll) {
    throw new AppError(
      409,
      'Payroll payment balance changed concurrently. Please refresh and try again.'
    );
  }

  let tx;
  try {
    tx = await Transaction.create({
      companyId: req.companyId,
      workerId: payroll.workerId,
      projectId: payroll.projectId || null,
      siteId: payroll.siteId || null,
      payrollId: payroll._id,
      salaryMonth: payroll.month,
      type: 'salary_payment',
      amount: roundedAmount,
      paymentMethod,
      referenceNumber: referenceNumber || '',
      idempotencyKey: idempotencyKey || null,
      transactionDate: new Date(paymentDate),
      notes: notes || '',
      status: 'completed',
      recordedBy: req.user._id,
    });
  } catch (err) {
    // Roll back payroll counters if transaction insert fails (e.g. duplicate idempotencyKey)
    await Payroll.updateOne(
      { _id: payroll._id, companyId: req.companyId },
      {
        $set: {
          amountPaid: currentPaid,
          balanceDue: currentBalance,
          paymentStatus: computePaymentStatus(finalPayable, currentPaid).paymentStatus,
        },
      }
    );
    throw err;
  }

  await AuditLog.create({
    companyId: req.companyId,
    entityType: 'salary_payment',
    entityId: tx._id,
    action: 'salary_payment_record',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    reason: notes || `Recorded ${paymentMethod} salary payment of INR ${roundedAmount} for ${payroll.month}`,
    oldValue: {
      amountPaid: currentPaid,
      balanceDue: currentBalance,
      paymentStatus: payroll.paymentStatus || 'unpaid',
    },
    newValue: {
      transactionId: String(tx._id),
      amount: roundedAmount,
      paymentMethod,
      referenceNumber: referenceNumber || '',
      amountPaid: nextStats.amountPaid,
      balanceDue: nextStats.balanceDue,
      paymentStatus: nextStats.paymentStatus,
    },
    metadata: {
      payrollId: String(payroll._id),
      workerId: String(payroll.workerId),
      month: payroll.month,
    },
  });

  await tx.populate(txPopulate);

  await notifyWorkerPaymentRecorded({
    companyId: req.companyId,
    workerId: payroll.workerId,
    amount: roundedAmount,
    salaryMonth: payroll.month,
    paymentMethod,
  });

  return res.status(201).json({
    message:
      nextStats.paymentStatus === 'paid'
        ? `Full salary payment recorded (₹${roundedAmount.toLocaleString('en-IN')}). Payroll is now Paid.`
        : `Partial salary payment recorded (₹${roundedAmount.toLocaleString('en-IN')}). Remaining balance: ₹${nextStats.balanceDue.toLocaleString('en-IN')}.`,
    payment: serializeTransaction(tx),
    payrollSummary: {
      id: updatedPayroll._id,
      finalPayableSalary: finalPayable,
      amountPaid: nextStats.amountPaid,
      balanceDue: nextStats.balanceDue,
      paymentStatus: nextStats.paymentStatus,
    },
  });
}

// --- ADMIN: Reverse a Wrong Salary Payment (NEVER deleted) ---
export async function reverseSalaryPayment(req, res) {
  const { id } = req.params;
  const { reason } = req.validatedBody;
  assertValidObjectId(id, 'payment ID');

  const tx = await Transaction.findOne({
    _id: id,
    companyId: req.companyId,
    type: 'salary_payment',
  });
  if (!tx) throw new AppError(404, 'Salary payment transaction not found.');
  if (tx.status === 'reversed') {
    throw new AppError(409, 'This payment has already been reversed.');
  }

  const payroll = await Payroll.findOne({
    _id: tx.payrollId,
    companyId: req.companyId,
  });
  if (!payroll) throw new AppError(404, 'Linked payroll record not found.');

  // Atomic flip completed -> reversed
  const reversedOrig = await Transaction.findOneAndUpdate(
    { _id: tx._id, companyId: req.companyId, status: 'completed' },
    {
      $set: {
        status: 'reversed',
        reversedAt: new Date(),
        reversedBy: req.user._id,
        reversalReason: reason,
      },
    },
    { returnDocument: 'after' }
  );
  if (!reversedOrig) {
    throw new AppError(409, 'This payment has already been reversed.');
  }

  // Create paired reversal ledger entry
  const reversalTx = await Transaction.create({
    companyId: req.companyId,
    workerId: tx.workerId,
    projectId: tx.projectId,
    siteId: tx.siteId,
    payrollId: tx.payrollId,
    salaryMonth: tx.salaryMonth,
    type: 'salary_reversal',
    amount: tx.amount,
    paymentMethod: tx.paymentMethod,
    referenceNumber: tx.referenceNumber ? `REV-${tx.referenceNumber}` : '',
    transactionDate: new Date(),
    notes: `Reversal of payment ${tx._id}: ${reason}`,
    status: 'completed',
    reversesTransactionId: tx._id,
    recordedBy: req.user._id,
  });

  await Transaction.updateOne(
    { _id: tx._id },
    { $set: { reversalTransactionId: reversalTx._id } }
  );

  // Recalculate payroll paid total strictly from active completed salary_payment transactions
  const agg = await Transaction.aggregate([
    {
      $match: {
        companyId: new mongoose.Types.ObjectId(req.companyId),
        payrollId: payroll._id,
        type: 'salary_payment',
        status: 'completed',
      },
    },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);

  const oldSummary = {
    amountPaid: payroll.amountPaid || 0,
    balanceDue: payroll.balanceDue ?? 0,
    paymentStatus: payroll.paymentStatus || 'unpaid',
  };

  const finalPayable = roundMoney(payroll.finalPayableSalary ?? payroll.netPay);
  const newPaid = roundMoney(agg[0]?.total || 0);
  const nextStats = computePaymentStatus(finalPayable, newPaid);

  payroll.amountPaid = nextStats.amountPaid;
  payroll.balanceDue = nextStats.balanceDue;
  payroll.paymentStatus = nextStats.paymentStatus;
  await payroll.save();

  await AuditLog.create({
    companyId: req.companyId,
    entityType: 'salary_payment',
    entityId: tx._id,
    action: 'salary_payment_reverse',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    reason,
    oldValue: { ...oldSummary, paymentStatusTx: 'completed', amount: tx.amount },
    newValue: {
      ...nextStats,
      paymentStatusTx: 'reversed',
      reversalTransactionId: String(reversalTx._id),
    },
    metadata: {
      payrollId: String(payroll._id),
      workerId: String(payroll.workerId),
      month: payroll.month,
    },
  });

  const populatedOrig = await Transaction.findById(tx._id).populate(txPopulate);
  return res.json({
    message: `Payment of ₹${roundMoney(tx.amount).toLocaleString('en-IN')} reversed. Payroll balance is now ₹${nextStats.balanceDue.toLocaleString('en-IN')}.`,
    payment: serializeTransaction(populatedOrig),
    reversalTransactionId: reversalTx._id,
    payrollSummary: {
      id: payroll._id,
      finalPayableSalary: finalPayable,
      ...nextStats,
    },
  });
}

// --- ADMIN: List Salary Payments (optionally filtered by payrollId, workerId, month) ---
export async function listSalaryPayments(req, res) {
  const filter = {
    companyId: req.companyId,
    type: { $in: ['salary_payment', 'salary_reversal'] },
  };
  if (req.query.payrollId) {
    assertValidObjectId(String(req.query.payrollId), 'payroll ID');
    filter.payrollId = req.query.payrollId;
  }
  if (req.query.workerId) {
    assertValidObjectId(String(req.query.workerId), 'worker ID');
    filter.workerId = req.query.workerId;
  }
  if (req.query.month) {
    filter.salaryMonth = String(req.query.month);
  }

  const txs = await Transaction.find(filter)
    .populate(txPopulate)
    .sort({ transactionDate: -1, createdAt: -1 });

  return res.json({
    count: txs.length,
    payments: txs.map(serializeTransaction),
  });
}

// --- WORKER: View Own Salary Payment History ---
export async function listMySalaryPayments(req, res) {
  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  });
  if (!worker) {
    throw new AppError(404, 'No worker profile is linked to your login account yet.');
  }

  const txs = await Transaction.find({
    companyId: req.companyId,
    workerId: worker._id,
    type: 'salary_payment',
  })
    .populate(txPopulate)
    .sort({ transactionDate: -1, createdAt: -1 });

  return res.json({
    count: txs.length,
    company: {
      name: req.company.name,
      code: req.company.code,
    },
    payments: txs.map(serializeTransaction),
  });
}

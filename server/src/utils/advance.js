import AdvancePayment from '../models/advancePayment.model.js';
import Attendance from '../models/attendance.model.js';
import Payroll from '../models/payroll.model.js';
import {
  calculatePayrollForWorker,
  getPayrollPolicy,
  roundMoney,
} from './payroll.js';

export function getNextMonthString(monthStr) {
  const [y, m] = String(monthStr).split('-').map(Number);
  const nextY = m === 12 ? y + 1 : y;
  const nextM = m === 12 ? 1 : m + 1;
  return `${nextY}-${String(nextM).padStart(2, '0')}`;
}

/**
 * Finds the next YYYY-MM strictly after `startAfterMonth` that does not yet have
 * an APPROVED payroll for this worker.
 */
export async function findNextUnapprovedMonth({
  companyId,
  workerId,
  startAfterMonth,
}) {
  let candidate = getNextMonthString(startAfterMonth);
  for (let i = 0; i < 24; i += 1) {
    const approved = await Payroll.findOne({
      companyId,
      workerId,
      month: candidate,
      status: 'approved',
    }).select('_id');
    if (!approved) return candidate;
    candidate = getNextMonthString(candidate);
  }
  return candidate;
}

/**
 * Reuses the existing payroll calculation engine to compute a worker's
 * current earned salary and available advance balance for a given salary month.
 * Both PENDING and APPROVED-unpaid advances reduce availableBalance so total
 * requests can never exceed earned salary.
 */
export async function getWorkerAdvanceBalance({
  companyId,
  company,
  worker,
  salaryMonth,
  excludeAdvanceId = null,
}) {
  const policy = getPayrollPolicy(company);

  const [attendanceRecords, existingPayroll, advances] = await Promise.all([
    Attendance.find({
      companyId,
      workerId: worker._id,
      date: { $regex: `^${salaryMonth}-` },
    }),
    Payroll.findOne({
      companyId,
      workerId: worker._id,
      month: salaryMonth,
    }),
    AdvancePayment.find({
      companyId,
      workerId: worker._id,
      salaryMonth,
      ...(excludeAdvanceId ? { _id: { $ne: excludeAdvanceId } } : {}),
    }),
  ]);

  let earnedSalary = 0;
  let existingBonus = 0;
  let existingOtherDeductions = 0;

  if (existingPayroll && existingPayroll.status === 'approved') {
    earnedSalary = roundMoney(existingPayroll.grossPay);
    existingBonus = roundMoney(existingPayroll.bonusTotal || 0);
    existingOtherDeductions = roundMoney(existingPayroll.deductionTotal || 0);
  } else {
    const calc = calculatePayrollForWorker({
      worker,
      monthStr: salaryMonth,
      attendanceRecords,
      policy,
      paidLeaveOverride: existingPayroll?.paidLeaveDays,
    });
    earnedSalary = roundMoney(calc.grossPay);
    existingBonus = roundMoney(existingPayroll?.bonusTotal || 0);
    existingOtherDeductions = roundMoney(existingPayroll?.deductionTotal || 0);
  }

  let totalRequested = 0;
  let totalPending = 0;
  let totalApprovedReserved = 0;
  let totalPaid = 0;

  for (const adv of advances) {
    if (adv.status !== 'REJECTED') {
      totalRequested += Number(adv.amountRequested || 0);
    }
    if (adv.status === 'PENDING') {
      totalPending += Number(adv.amountRequested || 0);
    } else if (adv.status === 'APPROVED') {
      totalApprovedReserved += Number(adv.amountApproved ?? adv.amountRequested ?? 0);
    } else if (adv.status === 'PAID') {
      totalPaid += Number(adv.amountPaid || 0);
    }
  }

  totalRequested = roundMoney(totalRequested);
  totalPending = roundMoney(totalPending);
  totalApprovedReserved = roundMoney(totalApprovedReserved);
  totalPaid = roundMoney(totalPaid);

  // Pending AND approved-unpaid advances BOTH reduce available balance to request.
  const availableBalance = roundMoney(
    Math.max(
      0,
      earnedSalary -
        totalPaid -
        existingOtherDeductions -
        totalApprovedReserved -
        totalPending
    )
  );
  const rawRemainingSalary = roundMoney(
    Math.max(0, earnedSalary + existingBonus - existingOtherDeductions - totalPaid)
  );

  return {
    salaryMonth,
    earnedSalary,
    existingBonus,
    existingOtherDeductions,
    totalRequested,
    totalPending,
    totalApprovedReserved,
    totalPaid,
    availableBalance,
    remainingSalaryBalance: rawRemainingSalary,
    payrollStatus: existingPayroll?.status || null,
    payrollId: existingPayroll?._id || null,
  };
}

/**
 * Returns ONLY PAID advances for the worker and salaryMonth that are NOT already
 * locked into a different approved payroll (prevents double-deduction).
 */
export async function getEligiblePaidAdvancesForPayroll({
  companyId,
  workerId,
  month,
  currentPayrollId = null,
}) {
  const filter = {
    companyId,
    workerId,
    salaryMonth: month,
    status: 'PAID',
    $or: [
      { deductedInPayrollId: null },
      ...(currentPayrollId ? [{ deductedInPayrollId: currentPayrollId }] : []),
    ],
  };

  const paidAdvances = await AdvancePayment.find(filter).sort({
    paymentDate: 1,
    createdAt: 1,
  });

  const uniqueMap = new Map();
  for (const adv of paidAdvances) {
    uniqueMap.set(String(adv._id), adv);
  }
  const uniqueList = Array.from(uniqueMap.values());

  const advancePaymentIds = uniqueList.map((a) => a._id);
  const advanceDeductionDetails = uniqueList.map((a) => ({
    advanceId: a._id,
    requestDate: a.requestDate,
    amountRequested: roundMoney(a.amountRequested),
    amountApproved: roundMoney(a.amountApproved ?? a.amountRequested),
    amountPaid: roundMoney(a.amountPaid),
    paymentDate: a.paymentDate,
    paymentMethod: a.paymentMethod || '',
    transactionReference: a.transactionReference || '',
    carriedForwardFromMonth: a.carriedForwardFromMonth || null,
  }));

  const totalAdvancePaid = roundMoney(
    uniqueList.reduce((sum, a) => sum + Number(a.amountPaid || 0), 0)
  );

  return {
    advancePaymentIds,
    advanceDeductionDetails,
    totalAdvancePaid,
  };
}

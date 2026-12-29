import AdvancePayment from '../models/advancePayment.model.js';
import Attendance from '../models/attendance.model.js';
import Payroll from '../models/payroll.model.js';
import {
  calculatePayrollForWorker,
  getPayrollPolicy,
  roundMoney,
} from './payroll.js';

/**
 * Reuses the existing payroll calculation engine to compute a worker's
 * current earned salary and available advance balance for a given salary month.
 * Never duplicates wage calculation logic.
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

  // If payroll is already approved/locked, use its frozen grossPay; otherwise reuse calculator.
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

  // Available Balance = Earned Salary - Paid Advances - Existing Other Deductions - Approved (unpaid) Reserved Advances
  const availableBalance = roundMoney(
    Math.max(
      0,
      earnedSalary - totalPaid - existingOtherDeductions - totalApprovedReserved
    )
  );
  const rawRemainingSalary = roundMoney(
    earnedSalary + existingBonus - existingOtherDeductions - totalPaid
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

  // Deduplicate by _id defensively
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

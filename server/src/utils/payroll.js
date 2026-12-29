import { getLocalDateString } from './attendance.js';
import { AppError } from './errors.js';

export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function getCurrentMonthIST(now = new Date(), timeZone = 'Asia/Kolkata') {
  return getLocalDateString(now, timeZone).slice(0, 7);
}

// True only when the payroll month is strictly before the current month in Asia/Kolkata.
export function hasMonthEnded(monthStr, timeZone = 'Asia/Kolkata', now = new Date()) {
  const currentMonth = getCurrentMonthIST(now, timeZone);
  return String(monthStr) < currentMonth;
}

export function getPayrollPolicy(company) {
  const settings = company?.settings || {};
  return {
    timezone: settings.timezone || 'Asia/Kolkata',
    weeklyOffDays: Array.isArray(settings.weeklyOffDays)
      ? settings.weeklyOffDays
      : [0], // Sunday
    holidays: Array.isArray(settings.holidays) ? settings.holidays : [],
    paidLeaveDays:
      settings.paidLeaveDays !== undefined ? Number(settings.paidLeaveDays) : 0,
    currency: settings.currency || 'INR',
  };
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function getMonthDates(monthStr) {
  const match = String(monthStr || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    throw new AppError(400, 'Month must be in YYYY-MM format.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new AppError(400, 'Month must be between 01 and 12.');
  }

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dates = [];
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dateStr = `${year}-${pad2(month)}-${pad2(d)}`;
    const dayOfWeek = new Date(Date.UTC(year, month - 1, d)).getUTCDay();
    dates.push({ dateStr, dayOfWeek });
  }

  return {
    year,
    month,
    daysInMonth,
    dates,
    periodStart: new Date(`${year}-${pad2(month)}-01T00:00:00+05:30`),
    periodEnd: new Date(
      `${year}-${pad2(month)}-${pad2(daysInMonth)}T23:59:59+05:30`
    ),
  };
}

export function getEffectiveRateForDate(worker, dateStr, timeZone = 'Asia/Kolkata') {
  const history = Array.isArray(worker.wageHistory) ? worker.wageHistory : [];
  if (history.length === 0) {
    return {
      workerType: worker.workerType,
      amount: Number(worker.wageAmount),
      effectiveFrom: getLocalDateString(worker.joiningDate, timeZone),
    };
  }

  const normalized = history
    .map((entry, idx) => ({
      workerType: entry.workerType,
      amount: Number(entry.amount),
      effectiveFrom: getLocalDateString(new Date(entry.effectiveFrom), timeZone),
      createdAt: entry.createdAt ? new Date(entry.createdAt).getTime() : 0,
      idx,
    }))
    .sort((a, b) => {
      if (a.effectiveFrom !== b.effectiveFrom) {
        return a.effectiveFrom.localeCompare(b.effectiveFrom);
      }
      if (a.createdAt !== b.createdAt) {
        return a.createdAt - b.createdAt;
      }
      return a.idx - b.idx;
    });

  let selected = null;
  for (const entry of normalized) {
    if (entry.effectiveFrom <= dateStr) {
      selected = entry;
    } else {
      break;
    }
  }

  if (!selected) {
    // Fallback to earliest recorded rate if worker joining date precedes history
    selected = normalized[0];
  }

  return {
    workerType: selected.workerType,
    amount: selected.amount,
    effectiveFrom: selected.effectiveFrom,
  };
}

export function calculatePayrollForWorker({
  worker,
  monthStr,
  attendanceRecords,
  policy,
  paidLeaveOverride = undefined,
}) {
  const { daysInMonth, dates, periodStart, periodEnd } = getMonthDates(monthStr);
  const weeklyOffSet = new Set(policy.weeklyOffDays || [0]);
  const monthHolidaySet = new Set(
    (policy.holidays || []).filter((h) => h.startsWith(`${monthStr}-`))
  );

  // Working days in the full calendar month (basis for monthly salary proration).
  let workingDaysInMonth = 0;
  for (const d of dates) {
    if (!weeklyOffSet.has(d.dayOfWeek) && !monthHolidaySet.has(d.dateStr)) {
      workingDaysInMonth += 1;
    }
  }

  if (workingDaysInMonth <= 0) {
    throw new AppError(
      400,
      `Month ${monthStr} has 0 working days with the current weekly-off and holiday settings.`
    );
  }

  const joinDateStr = getLocalDateString(new Date(worker.joiningDate), policy.timezone);
  const attMap = new Map(attendanceRecords.map((r) => [r.date, r]));

  const dailyBreakdown = [];
  const ratesUsedMap = new Map();
  const unmarkedDates = [];
  const missingCheckOutDates = [];

  let weeklyOffCount = 0;
  let holidayCount = 0;
  let notJoinedDays = 0;
  let eligibleWorkingDays = 0;
  let presentDays = 0;
  let halfDays = 0;
  let absentDays = 0;
  let unmarkedDays = 0;
  let lateCount = 0;
  let totalHoursWorked = 0;

  let rawDailySum = 0;
  let rawMonthlySum = 0;
  let monthlyUnitCount = 0;
  let dailyUnitCount = 0;

  let hasSingleMonthlyRate = true;
  let firstMonthlyRate = null;
  let lastEffectiveRate = null;

  for (const { dateStr, dayOfWeek } of dates) {
    const rate = getEffectiveRateForDate(worker, dateStr, policy.timezone);
    const rateKey = `${rate.workerType}:${rate.amount}:${rate.effectiveFrom}`;
    if (!ratesUsedMap.has(rateKey) && dateStr >= joinDateStr) {
      ratesUsedMap.set(rateKey, rate);
    }

    const perDayUnrounded =
      rate.workerType === 'monthly'
        ? rate.amount / workingDaysInMonth
        : rate.amount;
    const perDayDisplay = roundMoney(perDayUnrounded);

    const rec = attMap.get(dateStr) || null;
    const missingCheckOut = Boolean(rec?.checkIn?.time && !rec?.checkOut?.time);
    const isLate = Boolean(rec?.isLate);

    if (dateStr < joinDateStr) {
      notJoinedDays += 1;
      dailyBreakdown.push({
        date: dateStr,
        dayOfWeek,
        category: 'not_joined',
        workerType: rate.workerType,
        rateAmount: rate.amount,
        perDayRate: perDayDisplay,
        payableUnits: 0,
        amount: 0,
        missingCheckOut: false,
        isLate: false,
      });
      continue;
    }

    lastEffectiveRate = rate;

    if (monthHolidaySet.has(dateStr)) {
      holidayCount += 1;
      if (missingCheckOut) missingCheckOutDates.push(dateStr);
      dailyBreakdown.push({
        date: dateStr,
        dayOfWeek,
        category: 'holiday',
        workerType: rate.workerType,
        rateAmount: rate.amount,
        perDayRate: perDayDisplay,
        payableUnits: 0,
        amount: 0,
        missingCheckOut,
        isLate,
      });
      continue;
    }

    if (weeklyOffSet.has(dayOfWeek)) {
      weeklyOffCount += 1;
      if (missingCheckOut) missingCheckOutDates.push(dateStr);
      dailyBreakdown.push({
        date: dateStr,
        dayOfWeek,
        category: 'weekly_off',
        workerType: rate.workerType,
        rateAmount: rate.amount,
        perDayRate: perDayDisplay,
        payableUnits: 0,
        amount: 0,
        missingCheckOut,
        isLate,
      });
      continue;
    }

    eligibleWorkingDays += 1;
    if (missingCheckOut) missingCheckOutDates.push(dateStr);
    if (isLate) lateCount += 1;
    if (rec?.hoursWorked) {
      totalHoursWorked += Number(rec.hoursWorked);
    }

    let category = 'unmarked';
    let payableUnits = 0;

    if (!rec) {
      category = 'unmarked';
      unmarkedDays += 1;
      unmarkedDates.push(dateStr);
    } else if (rec.status === 'present') {
      category = 'present';
      presentDays += 1;
      payableUnits = 1;
    } else if (rec.status === 'half_day') {
      category = 'half_day';
      halfDays += 1;
      payableUnits = 0.5;
    } else {
      category = 'absent';
      absentDays += 1;
    }

    const dayAmountUnrounded = perDayUnrounded * payableUnits;

    if (payableUnits > 0) {
      if (rate.workerType === 'daily') {
        rawDailySum += dayAmountUnrounded;
        dailyUnitCount += payableUnits;
      } else {
        rawMonthlySum += dayAmountUnrounded;
        monthlyUnitCount += payableUnits;
        if (firstMonthlyRate === null) {
          firstMonthlyRate = rate.amount;
        } else if (firstMonthlyRate !== rate.amount) {
          hasSingleMonthlyRate = false;
        }
      }
    }

    dailyBreakdown.push({
      date: dateStr,
      dayOfWeek,
      category,
      workerType: rate.workerType,
      rateAmount: rate.amount,
      perDayRate: perDayDisplay,
      payableUnits,
      amount: roundMoney(dayAmountUnrounded),
      missingCheckOut,
      isLate,
    });
  }

  const endRate =
    lastEffectiveRate ||
    getEffectiveRateForDate(
      worker,
      dates[dates.length - 1].dateStr,
      policy.timezone
    );

  // Paid leave applies only for monthly workers (or if explicitly configured for a monthly period),
  // capped at unpaid eligible working days so total payable days never exceeds eligible working days.
  const workedPayableDays = roundMoney(presentDays + 0.5 * halfDays);
  const requestedLeave =
    paidLeaveOverride !== undefined
      ? Number(paidLeaveOverride)
      : endRate.workerType === 'monthly'
        ? Number(policy.paidLeaveDays || 0)
        : 0;

  const maxLeaveApplicable =
    endRate.workerType === 'monthly'
      ? Math.max(0, roundMoney(eligibleWorkingDays - workedPayableDays))
      : 0;
  const appliedPaidLeave = roundMoney(
    Math.min(Math.max(0, requestedLeave), maxLeaveApplicable)
  );

  let paidLeavePay = 0;
  let grossPay = 0;

  if (dailyUnitCount === 0 && endRate.workerType === 'monthly' && hasSingleMonthlyRate) {
    // Exact proration formula with zero cumulative rounding drift:
    // (salary / workingDaysInMonth) * (workedPayableDays + appliedPaidLeave)
    const monthlySalary = firstMonthlyRate ?? endRate.amount;
    const totalMonthlyPayable = workedPayableDays + appliedPaidLeave;
    paidLeavePay = roundMoney((monthlySalary / workingDaysInMonth) * appliedPaidLeave);
    grossPay = roundMoney((monthlySalary / workingDaysInMonth) * totalMonthlyPayable);
  } else {
    paidLeavePay =
      endRate.workerType === 'monthly' && appliedPaidLeave > 0
        ? roundMoney((endRate.amount / workingDaysInMonth) * appliedPaidLeave)
        : 0;
    grossPay = roundMoney(rawDailySum + rawMonthlySum + paidLeavePay);
  }

  const payableDays = roundMoney(workedPayableDays + appliedPaidLeave);

  return {
    periodStart,
    periodEnd,
    wageTypeSnapshot: endRate.workerType,
    wageRateSnapshot: endRate.amount,
    ratesUsed: Array.from(ratesUsedMap.values()),
    calendarSettingsSnapshot: {
      weeklyOffDays: policy.weeklyOffDays,
      holidays: Array.from(monthHolidaySet).sort(),
      paidLeaveAllowance: Number(policy.paidLeaveDays || 0),
    },
    totalDaysInMonth: daysInMonth,
    workingDaysInMonth,
    eligibleWorkingDays,
    weeklyOffCount,
    holidayCount,
    notJoinedDays,
    presentDays,
    halfDays,
    absentDays,
    unmarkedDays,
    paidLeaveDays: appliedPaidLeave,
    payableDays,
    lateCount,
    totalHoursWorked: roundMoney(totalHoursWorked),
    warnings: {
      unmarkedDates,
      missingCheckOutDates,
    },
    dailyBreakdown,
    grossPay,
    paidLeavePay,
  };
}

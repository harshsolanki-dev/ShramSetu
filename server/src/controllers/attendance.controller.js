import mongoose from 'mongoose';
import QRCode from 'qrcode';
import Attendance from '../models/attendance.model.js';
import AuditLog from '../models/auditLog.model.js';
import Company from '../models/company.model.js';
import LeaveRequest from '../models/leaveRequest.model.js';
import Site from '../models/site.model.js';
import Worker from '../models/worker.model.js';
import { notifyWorkerAttendanceMarked } from '../services/notification.service.js';
import { AppError } from '../utils/errors.js';
import {
  buildKolkataDate,
  calculateDistanceMeters,
  computeLateInfo,
  computeWorkMetrics,
  getAttendancePolicy,
  getLocalDateString,
  getLocalTimeString,
  signSiteQrToken,
  verifySiteQrToken,
} from '../utils/attendance.js';

function assertValidObjectId(id, label = 'ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

async function getManagerAssignedSiteIds(companyId, managerId) {
  return Site.distinct('_id', {
    companyId,
    assignedManagerId: managerId,
    isArchived: false,
  });
}

function snapshotAttendance(record, timeZone) {
  if (!record) return null;
  return {
    status: record.status,
    date: record.date,
    checkInTime: record.checkIn?.time
      ? getLocalTimeString(record.checkIn.time, timeZone)
      : null,
    checkOutTime: record.checkOut?.time
      ? getLocalTimeString(record.checkOut.time, timeZone)
      : null,
    hoursWorked: record.hoursWorked,
    overtimeHours: record.overtimeHours,
    isLate: record.isLate,
    lateMinutes: record.lateMinutes,
    source: record.source,
    manualReason: record.manualReason || '',
  };
}

function serializeAttendance(record, timeZone) {
  if (!record) return null;
  const workerObj =
    record.workerId && typeof record.workerId === 'object' && record.workerId._id
      ? record.workerId
      : null;
  const siteObj =
    record.siteId && typeof record.siteId === 'object' && record.siteId._id
      ? record.siteId
      : null;

  return {
    id: record._id,
    companyId: record.companyId,
    projectId: record.projectId,
    siteId: siteObj ? siteObj._id : record.siteId,
    site: siteObj
      ? { id: siteObj._id, name: siteObj.name, code: siteObj.code }
      : null,
    workerId: workerObj ? workerObj._id : record.workerId,
    worker: workerObj
      ? {
          id: workerObj._id,
          name: workerObj.name,
          workerCode: workerObj.workerCode,
          designation: workerObj.designation,
          workerType: workerObj.workerType,
        }
      : null,
    date: record.date,
    checkIn: record.checkIn
      ? {
          time: record.checkIn.time,
          localTime: getLocalTimeString(record.checkIn.time, timeZone),
          distanceMeters: record.checkIn.distanceMeters,
          accuracyMeters: record.checkIn.accuracyMeters,
          qrVerified: record.checkIn.qrVerified,
          gpsVerified: record.checkIn.gpsVerified,
          method: record.checkIn.method,
        }
      : null,
    checkOut: record.checkOut
      ? {
          time: record.checkOut.time,
          localTime: getLocalTimeString(record.checkOut.time, timeZone),
          distanceMeters: record.checkOut.distanceMeters,
          accuracyMeters: record.checkOut.accuracyMeters,
          qrVerified: record.checkOut.qrVerified,
          gpsVerified: record.checkOut.gpsVerified,
          method: record.checkOut.method,
        }
      : null,
    hoursWorked: record.hoursWorked,
    overtimeHours: record.overtimeHours,
    isLate: record.isLate,
    lateMinutes: record.lateMinutes,
    status: record.status,
    source: record.source,
    manualReason: record.manualReason || '',
    updatedAt: record.updatedAt,
  };
}

async function verifyWorkerPunchRequirements(req) {
  const { qrToken, latitude, longitude, accuracy } = req.validatedBody;
  const policy = getAttendancePolicy(req.company);

  // 1. Validate worker profile & assigned site
  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  });
  if (!worker) {
    throw new AppError(
      404,
      'No worker profile is linked to your account. Contact your company admin.'
    );
  }
  if (worker.status !== 'active') {
    throw new AppError(
      403,
      'Your worker profile is inactive. You cannot mark attendance.'
    );
  }

  const site = await Site.findOne({
    _id: worker.assignedSiteId,
    companyId: req.companyId,
    isArchived: false,
  });
  if (!site) {
    throw new AppError(
      400,
      'Your assigned site is archived or unavailable. Contact your company admin.'
    );
  }

  // 2. Verify signed 60s QR token (signature + expiry + company + assigned site)
  const payload = verifySiteQrToken(qrToken);
  if (payload.cid !== String(req.companyId)) {
    throw new AppError(403, 'This QR code belongs to a different company.');
  }
  if (payload.sid !== String(site._id)) {
    throw new AppError(
      403,
      'This QR code is for a different construction site. Scan the QR for your assigned site.'
    );
  }

  // 3. Reject poor GPS accuracy
  if (accuracy > policy.maxGpsAccuracyMeters) {
    throw new AppError(
      400,
      `GPS accuracy is too poor (${Math.round(accuracy)}m). Maximum allowed is ${policy.maxGpsAccuracyMeters}m. Move outdoors with a clear sky view and enable High Accuracy location.`
    );
  }

  // 4. Verify GPS position is inside the site geofence radius
  const [siteLng, siteLat] = site.location.coordinates;
  const distanceMeters = calculateDistanceMeters(
    latitude,
    longitude,
    siteLat,
    siteLng
  );
  if (distanceMeters > site.attendanceRadiusMeters) {
    throw new AppError(
      403,
      `You are outside the allowed site radius (${Math.round(distanceMeters)}m away; allowed ${site.attendanceRadiusMeters}m).`
    );
  }

  return { worker, site, policy, distanceMeters, latitude, longitude, accuracy };
}

// --- Settings ---
export async function getSettings(req, res) {
  return res.json({
    settings: getAttendancePolicy(req.company),
  });
}

export async function updateSettings(req, res) {
  const company = await Company.findById(req.companyId);
  if (!company) {
    throw new AppError(404, 'Company not found.');
  }

  const updates = req.validatedBody;
  const nextHalf = updates.halfDayHours ?? company.settings.halfDayHours ?? 4;
  const nextFull = updates.fullDayHours ?? company.settings.defaultShiftHours ?? 8;
  if (nextHalf >= nextFull) {
    throw new AppError(400, 'Half-day hours must be less than full-day hours.');
  }

  if (updates.shiftStartTime !== undefined) {
    company.settings.shiftStartTime = updates.shiftStartTime;
  }
  if (updates.lateGraceMinutes !== undefined) {
    company.settings.lateGraceMinutes = updates.lateGraceMinutes;
  }
  if (updates.halfDayHours !== undefined) {
    company.settings.halfDayHours = updates.halfDayHours;
  }
  if (updates.fullDayHours !== undefined) {
    company.settings.defaultShiftHours = updates.fullDayHours;
  }

  await company.save();

  return res.json({
    message: 'Attendance settings updated.',
    settings: getAttendancePolicy(company),
  });
}

// --- Site QR (60s signed, auto-refreshed by UI) ---
export async function getSiteQr(req, res) {
  const { siteId } = req.params;
  assertValidObjectId(siteId, 'site ID');

  const isAdmin = req.user.role === 'company_admin';
  const site = await Site.findOne({
    _id: siteId,
    companyId: req.companyId,
    isArchived: false,
  }).populate('projectId', 'name code');

  if (!site) {
    throw new AppError(404, 'Active site not found.');
  }

  if (!isAdmin && String(site.assignedManagerId) !== String(req.user._id)) {
    throw new AppError(
      403,
      'Access denied. You are not assigned to this site.'
    );
  }

  const policy = getAttendancePolicy(req.company);
  const qrPayload = signSiteQrToken({
    siteId: site._id,
    companyId: req.companyId,
    ttlSeconds: policy.qrTtlSeconds,
  });

  const qrImageDataUrl = await QRCode.toDataURL(qrPayload.token, {
    width: 340,
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });

  return res.json({
    site: {
      id: site._id,
      name: site.name,
      code: site.code,
      address: site.address,
      attendanceRadiusMeters: site.attendanceRadiusMeters,
      project: site.projectId
        ? { id: site.projectId._id, name: site.projectId.name, code: site.projectId.code }
        : null,
    },
    qrToken: qrPayload.token,
    qrImageDataUrl,
    issuedAt: qrPayload.issuedAt,
    expiresAt: qrPayload.expiresAt,
    ttlSeconds: qrPayload.ttlSeconds,
    serverTime: new Date().toISOString(),
  });
}

// --- Worker Check-In ---
export async function checkIn(req, res) {
  const { worker, site, policy, distanceMeters, latitude, longitude, accuracy } =
    await verifyWorkerPunchRequirements(req);

  const now = new Date(); // Strictly server time.
  const today = getLocalDateString(now, policy.timezone);

  const existing = await Attendance.findOne({
    companyId: req.companyId,
    workerId: worker._id,
    date: today,
  });

  if (existing) {
    if (existing.status === 'leave') {
      throw new AppError(
        409,
        `You are on approved leave today (${today}). Attendance check-in is blocked on leave days.`
      );
    }
    if (existing.checkIn?.time) {
      throw new AppError(409, 'You have already checked in today.');
    }
    throw new AppError(
      409,
      `Attendance for today is already recorded as "${existing.status}". Ask your Site Manager or Admin to update it if needed.`
    );
  }

  const approvedLeaveToday = await LeaveRequest.findOne({
    companyId: req.companyId,
    workerId: worker._id,
    status: 'Approved',
    dates: today,
  }).select('leaveType fromDate toDate');

  if (approvedLeaveToday) {
    throw new AppError(
      409,
      `You are on approved ${approvedLeaveToday.leaveType} leave today (${today}). Attendance check-in is blocked on leave days.`
    );
  }

  const { isLate, lateMinutes } = computeLateInfo(now, policy);

  const record = await Attendance.create({
    companyId: req.companyId,
    projectId: site.projectId,
    siteId: site._id,
    workerId: worker._id,
    date: today,
    checkIn: {
      time: now,
      location: { type: 'Point', coordinates: [longitude, latitude] },
      accuracyMeters: Math.round(accuracy * 10) / 10,
      distanceMeters,
      qrVerified: true,
      gpsVerified: true,
      method: 'qr_gps',
    },
    isLate,
    lateMinutes,
    status: 'present',
    source: 'qr_gps',
  });

  await record.populate([
    { path: 'siteId', select: 'name code' },
    { path: 'workerId', select: 'name workerCode designation workerType' },
  ]);

  return res.status(201).json({
    message: isLate
      ? `Checked in (${lateMinutes} min late). Distance from site: ${Math.round(distanceMeters)}m.`
      : `Checked in on time. Distance from site: ${Math.round(distanceMeters)}m.`,
    attendance: serializeAttendance(record, policy.timezone),
  });
}

// --- Worker Check-Out ---
export async function checkOut(req, res) {
  const { worker, policy, distanceMeters, latitude, longitude, accuracy } =
    await verifyWorkerPunchRequirements(req);

  const now = new Date(); // Strictly server time.
  const today = getLocalDateString(now, policy.timezone);

  const record = await Attendance.findOne({
    companyId: req.companyId,
    workerId: worker._id,
    date: today,
  });

  if (!record || !record.checkIn?.time) {
    throw new AppError(400, 'You must check in before checking out.');
  }

  if (record.checkOut?.time) {
    throw new AppError(409, 'You have already checked out today.');
  }

  const { hoursWorked, overtimeHours, suggestedStatus } = computeWorkMetrics(
    record.checkIn.time,
    now,
    policy
  );

  record.checkOut = {
    time: now,
    location: { type: 'Point', coordinates: [longitude, latitude] },
    accuracyMeters: Math.round(accuracy * 10) / 10,
    distanceMeters,
    qrVerified: true,
    gpsVerified: true,
    method: 'qr_gps',
  };
  record.hoursWorked = hoursWorked;
  record.overtimeHours = overtimeHours;
  record.status = suggestedStatus;
  await record.save();

  await record.populate([
    { path: 'siteId', select: 'name code' },
    { path: 'workerId', select: 'name workerCode designation workerType' },
  ]);

  return res.json({
    message: `Checked out. Total worked: ${hoursWorked}h (${suggestedStatus.replace('_', ' ')}).`,
    attendance: serializeAttendance(record, policy.timezone),
  });
}

// --- Worker Own History & Today Status ---
export async function getMyAttendance(req, res) {
  const policy = getAttendancePolicy(req.company);
  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  }).populate('assignedSiteId', 'name code address attendanceRadiusMeters');

  if (!worker) {
    throw new AppError(
      404,
      'No worker profile is linked to your login account yet. Please contact your company admin.'
    );
  }

  const today = getLocalDateString(new Date(), policy.timezone);
  const monthParam = req.query.month ? String(req.query.month) : today.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(monthParam)) {
    throw new AppError(400, 'Month must be in YYYY-MM format.');
  }

  const [todayRecord, monthRecords] = await Promise.all([
    Attendance.findOne({
      companyId: req.companyId,
      workerId: worker._id,
      date: today,
    }).populate('siteId', 'name code'),
    Attendance.find({
      companyId: req.companyId,
      workerId: worker._id,
      date: { $regex: `^${monthParam}-` },
    })
      .populate('siteId', 'name code')
      .sort({ date: -1 }),
  ]);

  const summary = {
    present: 0,
    half_day: 0,
    absent: 0,
    lateCount: 0,
    totalHours: 0,
  };
  for (const r of monthRecords) {
    if (r.status === 'present') summary.present += 1;
    else if (r.status === 'half_day') summary.half_day += 1;
    else if (r.status === 'absent') summary.absent += 1;
    if (r.isLate) summary.lateCount += 1;
    summary.totalHours = Math.round((summary.totalHours + (r.hoursWorked || 0)) * 100) / 100;
  }

  return res.json({
    today,
    month: monthParam,
    policy,
    worker: {
      id: worker._id,
      name: worker.name,
      workerCode: worker.workerCode,
      designation: worker.designation,
      status: worker.status,
      assignedSite: worker.assignedSiteId
        ? {
            id: worker.assignedSiteId._id,
            name: worker.assignedSiteId.name,
            code: worker.assignedSiteId.code,
            attendanceRadiusMeters: worker.assignedSiteId.attendanceRadiusMeters,
          }
        : null,
    },
    todayRecord: serializeAttendance(todayRecord, policy.timezone),
    summary,
    records: monthRecords.map((r) => serializeAttendance(r, policy.timezone)),
  });
}

// --- Admin / Manager: Daily List (includes unmarked & no-login workers) ---
export async function getDailyAttendance(req, res) {
  const isAdmin = req.user.role === 'company_admin';
  const policy = getAttendancePolicy(req.company);
  const dateStr = req.query.date
    ? String(req.query.date)
    : getLocalDateString(new Date(), policy.timezone);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new AppError(400, 'Date must be in YYYY-MM-DD format.');
  }

  let allowedSiteIds = null;
  if (!isAdmin) {
    allowedSiteIds = await getManagerAssignedSiteIds(req.companyId, req.user._id);
  }

  const workerFilter = { companyId: req.companyId, status: 'active' };
  const attFilter = { companyId: req.companyId, date: dateStr };

  if (req.query.siteId) {
    const requestedSiteId = String(req.query.siteId);
    assertValidObjectId(requestedSiteId, 'site ID');
    if (!isAdmin && !allowedSiteIds.some((id) => String(id) === requestedSiteId)) {
      throw new AppError(403, 'Access denied. You are not assigned to this site.');
    }
    workerFilter.assignedSiteId = requestedSiteId;
    attFilter.siteId = requestedSiteId;
  } else if (!isAdmin) {
    workerFilter.assignedSiteId = { $in: allowedSiteIds };
    attFilter.siteId = { $in: allowedSiteIds };
  }

  const [workers, records] = await Promise.all([
    Worker.find(workerFilter)
      .select('name workerCode designation workerType assignedSiteId userId status')
      .populate('assignedSiteId', 'name code')
      .sort({ name: 1 }),
    Attendance.find(attFilter).populate('siteId', 'name code'),
  ]);

  const recordMap = new Map(records.map((r) => [String(r.workerId), r]));
  const rows = workers.map((w) => {
    const rec = recordMap.get(String(w._id)) || null;
    return {
      worker: {
        id: w._id,
        name: w.name,
        workerCode: w.workerCode,
        designation: w.designation,
        workerType: w.workerType,
        hasLogin: Boolean(w.userId),
        assignedSite: w.assignedSiteId
          ? {
              id: w.assignedSiteId._id,
              name: w.assignedSiteId.name,
              code: w.assignedSiteId.code,
            }
          : null,
      },
      attendance: serializeAttendance(rec, policy.timezone),
    };
  });

  const summary = {
    totalWorkers: rows.length,
    present: 0,
    half_day: 0,
    absent: 0,
    leave: 0,
    unmarked: 0,
    lateCount: 0,
  };
  for (const row of rows) {
    if (!row.attendance) summary.unmarked += 1;
    else {
      if (row.attendance.status === 'present') summary.present += 1;
      else if (row.attendance.status === 'half_day') summary.half_day += 1;
      else if (row.attendance.status === 'absent') summary.absent += 1;
      else if (row.attendance.status === 'leave') summary.leave += 1;
      if (row.attendance.isLate) summary.lateCount += 1;
    }
  }

  return res.json({ date: dateStr, policy, summary, rows });
}

// --- Admin / Manager: Monthly View ---
export async function getMonthlyAttendance(req, res) {
  const isAdmin = req.user.role === 'company_admin';
  const policy = getAttendancePolicy(req.company);
  const today = getLocalDateString(new Date(), policy.timezone);
  const monthParam = req.query.month ? String(req.query.month) : today.slice(0, 7);

  if (!/^\d{4}-\d{2}$/.test(monthParam)) {
    throw new AppError(400, 'Month must be in YYYY-MM format.');
  }

  const [year, month] = monthParam.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();

  let allowedSiteIds = null;
  if (!isAdmin) {
    allowedSiteIds = await getManagerAssignedSiteIds(req.companyId, req.user._id);
  }

  const workerFilter = { companyId: req.companyId, status: 'active' };
  const attFilter = {
    companyId: req.companyId,
    date: { $regex: `^${monthParam}-` },
  };

  if (req.query.siteId) {
    const requestedSiteId = String(req.query.siteId);
    assertValidObjectId(requestedSiteId, 'site ID');
    if (!isAdmin && !allowedSiteIds.some((id) => String(id) === requestedSiteId)) {
      throw new AppError(403, 'Access denied. You are not assigned to this site.');
    }
    workerFilter.assignedSiteId = requestedSiteId;
    attFilter.siteId = requestedSiteId;
  } else if (!isAdmin) {
    workerFilter.assignedSiteId = { $in: allowedSiteIds };
    attFilter.siteId = { $in: allowedSiteIds };
  }

  const [workers, records] = await Promise.all([
    Worker.find(workerFilter)
      .select('name workerCode designation workerType assignedSiteId userId')
      .populate('assignedSiteId', 'name code')
      .sort({ name: 1 }),
    Attendance.find(attFilter),
  ]);

  const byWorker = new Map();
  for (const r of records) {
    const key = String(r.workerId);
    if (!byWorker.has(key)) byWorker.set(key, []);
    byWorker.get(key).push(r);
  }

  const rows = workers.map((w) => {
    const list = byWorker.get(String(w._id)) || [];
    const days = {};
    const summary = {
      present: 0,
      half_day: 0,
      absent: 0,
      lateCount: 0,
      totalHours: 0,
    };

    for (const r of list) {
      const dayNum = Number(r.date.slice(8, 10));
      days[dayNum] = {
        id: r._id,
        status: r.status,
        isLate: r.isLate,
        hoursWorked: r.hoursWorked,
        source: r.source,
      };
      if (r.status === 'present') summary.present += 1;
      else if (r.status === 'half_day') summary.half_day += 1;
      else if (r.status === 'absent') summary.absent += 1;
      if (r.isLate) summary.lateCount += 1;
      summary.totalHours = Math.round((summary.totalHours + (r.hoursWorked || 0)) * 100) / 100;
    }

    return {
      worker: {
        id: w._id,
        name: w.name,
        workerCode: w.workerCode,
        designation: w.designation,
        workerType: w.workerType,
        hasLogin: Boolean(w.userId),
        assignedSite: w.assignedSiteId
          ? { id: w.assignedSiteId._id, name: w.assignedSiteId.name }
          : null,
      },
      days,
      summary,
    };
  });

  return res.json({ month: monthParam, daysInMonth, policy, rows });
}

// --- Admin / Assigned Site Manager: Manual Mark or Correction (+ AuditLog) ---
export async function manualMarkAttendance(req, res) {
  const { workerId, date, status, checkInTime, checkOutTime, reason } =
    req.validatedBody;
  assertValidObjectId(workerId, 'worker ID');

  const isAdmin = req.user.role === 'company_admin';
  const policy = getAttendancePolicy(req.company);

  const worker = await Worker.findOne({ _id: workerId, companyId: req.companyId });
  if (!worker) {
    throw new AppError(404, 'Worker not found.');
  }

  const site = await Site.findOne({
    _id: worker.assignedSiteId,
    companyId: req.companyId,
  });
  if (!site) {
    throw new AppError(400, "Worker's assigned site was not found.");
  }

  if (!isAdmin) {
    if (site.isArchived || String(site.assignedManagerId) !== String(req.user._id)) {
      throw new AppError(
        403,
        "Access denied. You are not assigned to this worker's site."
      );
    }
  }

  const existing = await Attendance.findOne({
    companyId: req.companyId,
    workerId: worker._id,
    date,
  });

  const oldValue = snapshotAttendance(existing, policy.timezone);

  let checkInDate = null;
  let checkOutDate = null;

  if (status !== 'absent') {
    if (checkInTime) {
      checkInDate = buildKolkataDate(date, checkInTime);
      if (!checkInDate) throw new AppError(400, 'Invalid check-in time.');
    }
    if (checkOutTime) {
      checkOutDate = buildKolkataDate(date, checkOutTime);
      if (!checkOutDate) throw new AppError(400, 'Invalid check-out time.');
    }
    if (checkInDate && checkOutDate && checkOutDate <= checkInDate) {
      throw new AppError(400, 'Check-out time must be after check-in time.');
    }
  }

  const { isLate, lateMinutes } =
    status !== 'absent' && checkInDate
      ? computeLateInfo(checkInDate, policy)
      : { isLate: false, lateMinutes: 0 };

  const { hoursWorked, overtimeHours } =
    status !== 'absent' && checkInDate && checkOutDate
      ? computeWorkMetrics(checkInDate, checkOutDate, policy)
      : { hoursWorked: 0, overtimeHours: 0 };

  const checkInPunch = checkInDate
    ? {
        time: checkInDate,
        qrVerified: false,
        gpsVerified: false,
        method: 'manual',
        accuracyMeters: null,
        distanceMeters: null,
      }
    : null;

  const checkOutPunch = checkOutDate
    ? {
        time: checkOutDate,
        qrVerified: false,
        gpsVerified: false,
        method: 'manual',
        accuracyMeters: null,
        distanceMeters: null,
      }
    : null;

  let record;
  let action;

  if (existing) {
    action = 'manual_update';
    existing.status = status;
    existing.checkIn = status === 'absent' ? null : checkInPunch ?? existing.checkIn;
    existing.checkOut =
      status === 'absent' ? null : checkOutTime ? checkOutPunch : existing.checkOut;

    if (status === 'absent') {
      existing.hoursWorked = 0;
      existing.overtimeHours = 0;
      existing.isLate = false;
      existing.lateMinutes = 0;
    } else if (checkInDate && checkOutDate) {
      existing.hoursWorked = hoursWorked;
      existing.overtimeHours = overtimeHours;
      existing.isLate = isLate;
      existing.lateMinutes = lateMinutes;
    } else if (checkInDate) {
      existing.isLate = isLate;
      existing.lateMinutes = lateMinutes;
    }

    existing.source = 'manual';
    existing.manualReason = reason;
    existing.updatedBy = req.user._id;
    await existing.save();
    record = existing;
  } else {
    action = 'manual_mark';
    record = await Attendance.create({
      companyId: req.companyId,
      projectId: site.projectId,
      siteId: site._id,
      workerId: worker._id,
      date,
      status,
      checkIn: checkInPunch,
      checkOut: checkOutPunch,
      hoursWorked,
      overtimeHours,
      isLate,
      lateMinutes,
      source: 'manual',
      manualReason: reason,
      markedBy: req.user._id,
      updatedBy: req.user._id,
    });
  }

  const newValue = snapshotAttendance(record, policy.timezone);

  const auditLog = await AuditLog.create({
    companyId: req.companyId,
    entityType: 'attendance',
    entityId: record._id,
    action,
    performedBy: req.user._id,
    performedByRole: req.user.role,
    reason,
    oldValue,
    newValue,
    metadata: {
      workerId: String(worker._id),
      workerName: worker.name,
      workerCode: worker.workerCode,
      siteId: String(site._id),
      siteName: site.name,
      date,
    },
  });

  await record.populate([
    { path: 'siteId', select: 'name code' },
    { path: 'workerId', select: 'name workerCode designation workerType' },
  ]);

  await notifyWorkerAttendanceMarked({
    companyId: req.companyId,
    workerId: worker._id,
    date,
    status,
  });

  return res.status(action === 'manual_mark' ? 201 : 200).json({
    message:
      action === 'manual_mark'
        ? `Attendance marked manually for ${worker.name} (${date}).`
        : `Attendance updated manually for ${worker.name} (${date}).`,
    attendance: serializeAttendance(record, policy.timezone),
    auditLogId: auditLog._id,
  });
}

// --- Audit Logs for an Attendance Record ---
export async function getAttendanceAuditLogs(req, res) {
  const { id } = req.params;
  assertValidObjectId(id, 'attendance ID');

  const isAdmin = req.user.role === 'company_admin';
  const record = await Attendance.findOne({ _id: id, companyId: req.companyId });
  if (!record) {
    throw new AppError(404, 'Attendance record not found.');
  }

  if (!isAdmin) {
    const allowedSiteIds = await getManagerAssignedSiteIds(
      req.companyId,
      req.user._id
    );
    if (!allowedSiteIds.some((sid) => String(sid) === String(record.siteId))) {
      throw new AppError(
        403,
        'Access denied. You are not assigned to this site.'
      );
    }
  }

  const logs = await AuditLog.find({
    companyId: req.companyId,
    entityType: 'attendance',
    entityId: record._id,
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
        ? {
            id: l.performedBy._id,
            name: l.performedBy.name,
            email: l.performedBy.email,
            role: l.performedBy.role,
          }
        : null,
      performedByRole: l.performedByRole,
      createdAt: l.createdAt,
    })),
  });
}

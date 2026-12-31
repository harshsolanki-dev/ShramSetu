import mongoose from 'mongoose';
import Attendance from '../models/attendance.model.js';
import LeaveRequest, { LEAVE_STATUSES } from '../models/leaveRequest.model.js';
import Site from '../models/site.model.js';
import Worker from '../models/worker.model.js';
import { notifyLeaveEvent } from '../services/notification.service.js';
import { getLocalDateString } from '../utils/attendance.js';
import { AppError } from '../utils/errors.js';

const TIMEZONE = 'Asia/Kolkata';
const MAX_LEAVE_DAYS = 60;

function assertValidObjectId(id, label = 'ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

function parseIsoUtc(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (
    dt.getUTCFullYear() !== Number(m[1]) ||
    dt.getUTCMonth() + 1 !== Number(m[2]) ||
    dt.getUTCDate() !== Number(m[3])
  ) {
    return null;
  }
  return dt;
}

function formatIsoUtc(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function expandDatesInclusive(fromDate, toDate) {
  const start = parseIsoUtc(fromDate);
  const end = parseIsoUtc(toDate);
  if (!start || !end) {
    throw new AppError(400, 'Please provide valid calendar dates (YYYY-MM-DD).');
  }
  if (end < start) {
    throw new AppError(400, '"To" date cannot be before "From" date.');
  }

  const dates = [];
  const cur = new Date(start.getTime());
  while (cur <= end) {
    dates.push(formatIsoUtc(cur));
    if (dates.length > MAX_LEAVE_DAYS) {
      throw new AppError(
        400,
        `A single leave request cannot exceed ${MAX_LEAVE_DAYS} days.`
      );
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

function shiftDateDays(isoDate, deltaDays) {
  const dt = parseIsoUtc(isoDate);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatIsoUtc(dt);
}

async function getManagerAssignedSiteIds(companyId, managerId) {
  return Site.distinct('_id', {
    companyId,
    assignedManagerId: managerId,
    isArchived: false,
  });
}

const leavePopulate = [
  { path: 'workerId', select: 'name workerCode designation workerType userId' },
  { path: 'siteId', select: 'name code assignedManagerId' },
  { path: 'projectId', select: 'name code' },
  { path: 'decidedBy', select: 'name role' },
];

function serializeLeave(doc) {
  if (!doc) return null;
  const workerObj =
    doc.workerId && typeof doc.workerId === 'object' && doc.workerId._id
      ? doc.workerId
      : null;
  const siteObj =
    doc.siteId && typeof doc.siteId === 'object' && doc.siteId._id
      ? doc.siteId
      : null;
  const projObj =
    doc.projectId && typeof doc.projectId === 'object' && doc.projectId._id
      ? doc.projectId
      : null;
  const deciderObj =
    doc.decidedBy && typeof doc.decidedBy === 'object' && doc.decidedBy._id
      ? doc.decidedBy
      : null;

  return {
    id: doc._id,
    companyId: doc.companyId,
    workerId: workerObj ? workerObj._id : doc.workerId,
    worker: workerObj
      ? {
          id: workerObj._id,
          name: workerObj.name,
          workerCode: workerObj.workerCode,
          designation: workerObj.designation,
          workerType: workerObj.workerType,
        }
      : null,
    siteId: siteObj ? siteObj._id : doc.siteId,
    site: siteObj
      ? { id: siteObj._id, name: siteObj.name, code: siteObj.code }
      : null,
    projectId: projObj ? projObj._id : doc.projectId,
    project: projObj
      ? { id: projObj._id, name: projObj.name, code: projObj.code }
      : null,
    fromDate: doc.fromDate,
    toDate: doc.toDate,
    dates: doc.dates || [],
    totalDays: doc.totalDays,
    leaveType: doc.leaveType,
    reason: doc.reason,
    status: doc.status,
    decidedBy: deciderObj
      ? { id: deciderObj._id, name: deciderObj.name, role: deciderObj.role }
      : null,
    decidedByRole: doc.decidedByRole || '',
    decidedAt: doc.decidedAt,
    rejectionReason: doc.rejectionReason || '',
    cancelledAt: doc.cancelledAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

// --- Worker: Apply for Leave ---
export async function createLeaveRequest(req, res) {
  const { fromDate, toDate, leaveType, reason } = req.validatedBody;

  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  }).populate('assignedSiteId', '_id projectId');
  if (!worker) {
    throw new AppError(
      404,
      'No worker profile is linked to your account. Contact your Company Admin.'
    );
  }
  if (worker.status !== 'active') {
    throw new AppError(
      403,
      'Your worker profile is inactive. You cannot apply for leave.'
    );
  }
  const assignedSite = worker.assignedSiteId;
  if (!assignedSite?._id || !assignedSite?.projectId) {
    throw new AppError(
      400,
      'You are not assigned to a valid construction site yet. Contact your Company Admin.'
    );
  }

  const dates = expandDatesInclusive(fromDate, toDate);
  const todayIST = getLocalDateString(new Date(), TIMEZONE);
  const minAllowedDate =
    leaveType === 'Sick' || leaveType === 'Emergency'
      ? shiftDateDays(todayIST, -3)
      : todayIST;

  if (fromDate < minAllowedDate) {
    if (leaveType === 'Sick' || leaveType === 'Emergency') {
      throw new AppError(
        400,
        `${leaveType} leave can only be applied up to 3 days back (earliest allowed: ${minAllowedDate}).`
      );
    }
    throw new AppError(
      400,
      `${leaveType} leave cannot be applied for past dates (today is ${todayIST}).`
    );
  }

  // Block overlapping Pending or Approved leave requests
  const overlapping = await LeaveRequest.findOne({
    companyId: req.companyId,
    workerId: worker._id,
    status: { $in: ['Pending', 'Approved'] },
    dates: { $in: dates },
  }).select('fromDate toDate status');

  if (overlapping) {
    throw new AppError(
      409,
      `You already have a ${overlapping.status} leave request (${overlapping.fromDate} to ${overlapping.toDate}) overlapping these dates.`
    );
  }

  const leave = await LeaveRequest.create({
    companyId: req.companyId,
    workerId: worker._id,
    userId: req.user._id,
    siteId: assignedSite._id,
    projectId: assignedSite.projectId,
    fromDate,
    toDate,
    dates,
    totalDays: dates.length,
    leaveType,
    reason,
    status: 'Pending',
  });

  await leave.populate(leavePopulate);

  await notifyLeaveEvent({
    companyId: req.companyId,
    leave,
    event: 'requested',
    actorUser: req.user,
  });

  return res.status(201).json({
    message: 'Leave request submitted.',
    leave: serializeLeave(leave),
  });
}

// --- Worker: View Own Leave Requests ---
export async function listMyLeaveRequests(req, res) {
  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  }).populate('assignedSiteId', 'name code');

  if (!worker) {
    throw new AppError(
      404,
      'No worker profile is linked to your account. Contact your Company Admin.'
    );
  }

  const filter = {
    companyId: req.companyId,
    workerId: worker._id,
  };
  if (req.query.status) {
    const st = String(req.query.status);
    if (!LEAVE_STATUSES.includes(st)) {
      throw new AppError(400, `Status must be one of: ${LEAVE_STATUSES.join(', ')}.`);
    }
    filter.status = st;
  }

  const leaves = await LeaveRequest.find(filter)
    .populate(leavePopulate)
    .sort({ createdAt: -1 });

  const summary = leaves.reduce(
    (acc, l) => {
      acc.total += 1;
      if (l.status === 'Pending') acc.pending += 1;
      else if (l.status === 'Approved') acc.approved += 1;
      else if (l.status === 'Rejected') acc.rejected += 1;
      else if (l.status === 'Cancelled') acc.cancelled += 1;
      return acc;
    },
    { total: 0, pending: 0, approved: 0, rejected: 0, cancelled: 0 }
  );

  return res.json({
    today: getLocalDateString(new Date(), TIMEZONE),
    worker: {
      id: worker._id,
      name: worker.name,
      workerCode: worker.workerCode,
      site: worker.assignedSiteId
        ? { id: worker.assignedSiteId._id, name: worker.assignedSiteId.name }
        : null,
    },
    summary,
    leaves: leaves.map(serializeLeave),
  });
}

// --- Worker: Cancel Own Pending Leave Request ---
export async function cancelLeaveRequest(req, res) {
  const { id } = req.params;
  assertValidObjectId(id, 'leave request ID');

  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  }).select('_id name');

  if (!worker) {
    throw new AppError(404, 'No worker profile is linked to your account.');
  }

  const existing = await LeaveRequest.findOne({
    _id: id,
    companyId: req.companyId,
  });
  if (!existing) {
    throw new AppError(404, 'Leave request not found.');
  }
  if (String(existing.workerId) !== String(worker._id)) {
    throw new AppError(403, 'Access denied. You can only cancel your own leave requests.');
  }
  if (existing.status !== 'Pending') {
    throw new AppError(
      409,
      `Only Pending leave requests can be cancelled (current status: ${existing.status}).`
    );
  }

  const updated = await LeaveRequest.findOneAndUpdate(
    {
      _id: id,
      companyId: req.companyId,
      workerId: worker._id,
      status: 'Pending',
    },
    {
      $set: {
        status: 'Cancelled',
        cancelledAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  ).populate(leavePopulate);

  if (!updated) {
    throw new AppError(
      409,
      'This leave request was already decided and can no longer be cancelled.'
    );
  }

  await notifyLeaveEvent({
    companyId: req.companyId,
    leave: updated,
    event: 'cancelled',
    actorUser: req.user,
  });

  return res.json({
    message: 'Leave request cancelled.',
    leave: serializeLeave(updated),
  });
}

// --- Admin & Site Manager: List Leave Requests ---
export async function listLeaveRequests(req, res) {
  const filter = { companyId: req.companyId };

  if (req.user.role === 'site_manager') {
    const allowedSiteIds = await getManagerAssignedSiteIds(
      req.companyId,
      req.user._id
    );
    if (allowedSiteIds.length === 0) {
      return res.json({
        count: 0,
        summary: { total: 0, pending: 0, approved: 0, rejected: 0, cancelled: 0 },
        leaves: [],
      });
    }
    if (req.query.siteId) {
      const requestedSiteId = String(req.query.siteId);
      assertValidObjectId(requestedSiteId, 'site ID');
      const allowed = allowedSiteIds.some((sid) => String(sid) === requestedSiteId);
      if (!allowed) {
        throw new AppError(403, 'Access denied. You are not assigned to this site.');
      }
      filter.siteId = requestedSiteId;
    } else {
      filter.siteId = { $in: allowedSiteIds };
    }
  } else if (req.query.siteId) {
    assertValidObjectId(String(req.query.siteId), 'site ID');
    filter.siteId = String(req.query.siteId);
  }

  if (req.query.status) {
    const st = String(req.query.status);
    if (!LEAVE_STATUSES.includes(st)) {
      throw new AppError(400, `Status must be one of: ${LEAVE_STATUSES.join(', ')}.`);
    }
    filter.status = st;
  }

  if (req.query.workerId) {
    assertValidObjectId(String(req.query.workerId), 'worker ID');
    filter.workerId = String(req.query.workerId);
  }

  if (req.query.date) {
    const dateStr = String(req.query.date).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      throw new AppError(400, 'Date filter must be in YYYY-MM-DD format.');
    }
    filter.dates = dateStr;
  }

  const leaves = await LeaveRequest.find(filter)
    .populate(leavePopulate)
    .sort({ createdAt: -1 });

  const summary = leaves.reduce(
    (acc, l) => {
      acc.total += 1;
      if (l.status === 'Pending') acc.pending += 1;
      else if (l.status === 'Approved') acc.approved += 1;
      else if (l.status === 'Rejected') acc.rejected += 1;
      else if (l.status === 'Cancelled') acc.cancelled += 1;
      return acc;
    },
    { total: 0, pending: 0, approved: 0, rejected: 0, cancelled: 0 }
  );

  return res.json({
    count: leaves.length,
    summary,
    leaves: leaves.map(serializeLeave),
  });
}

async function assertManagerCanDecide(req, leave) {
  if (req.user.role !== 'site_manager') return;
  const allowedSiteIds = await getManagerAssignedSiteIds(
    req.companyId,
    req.user._id
  );
  const ok = allowedSiteIds.some((sid) => String(sid) === String(leave.siteId));
  if (!ok) {
    throw new AppError(
      403,
      'Access denied. You can only manage leave requests for workers on your assigned sites.'
    );
  }
}

// --- Admin & Site Manager: Approve Leave Request (First decision is final) ---
export async function approveLeaveRequest(req, res) {
  const { id } = req.params;
  assertValidObjectId(id, 'leave request ID');

  const existing = await LeaveRequest.findOne({
    _id: id,
    companyId: req.companyId,
  });
  if (!existing) {
    throw new AppError(404, 'Leave request not found.');
  }

  await assertManagerCanDecide(req, existing);

  if (existing.status !== 'Pending') {
    throw new AppError(
      409,
      `First decision is final. This leave request is already ${existing.status}.`
    );
  }

  // Block approval if any requested day already has an attendance record
  const existingAttendance = await Attendance.find({
    companyId: req.companyId,
    workerId: existing.workerId,
    date: { $in: existing.dates },
  })
    .select('date status')
    .sort({ date: 1 });

  if (existingAttendance.length > 0) {
    const conflictDates = existingAttendance
      .map((a) => `${a.date} (${a.status})`)
      .join(', ');
    throw new AppError(
      409,
      `Cannot approve leave because attendance already exists for: ${conflictDates}.`
    );
  }

  // Double-check no overlapping Approved leave exists
  const overlapApproved = await LeaveRequest.findOne({
    _id: { $ne: existing._id },
    companyId: req.companyId,
    workerId: existing.workerId,
    status: 'Approved',
    dates: { $in: existing.dates },
  }).select('fromDate toDate');

  if (overlapApproved) {
    throw new AppError(
      409,
      `Cannot approve: overlaps with an already Approved leave (${overlapApproved.fromDate} to ${overlapApproved.toDate}).`
    );
  }

  // Atomic Pending -> Approved transition so concurrent clicks cannot flip a decision
  const updated = await LeaveRequest.findOneAndUpdate(
    { _id: id, companyId: req.companyId, status: 'Pending' },
    {
      $set: {
        status: 'Approved',
        decidedBy: req.user._id,
        decidedByRole: req.user.role,
        decidedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  ).populate(leavePopulate);

  if (!updated) {
    throw new AppError(
      409,
      'First decision is final. This leave request was already decided.'
    );
  }

  // Mark each approved leave date in Attendance as 'leave' (unpaid, shown as "Leave" not "Absent")
  const ops = updated.dates.map((dateStr) => ({
    updateOne: {
      filter: {
        companyId: req.companyId,
        workerId: updated.workerId._id || updated.workerId,
        date: dateStr,
      },
      update: {
        $setOnInsert: {
          companyId: req.companyId,
          projectId: updated.projectId._id || updated.projectId,
          siteId: updated.siteId._id || updated.siteId,
          workerId: updated.workerId._id || updated.workerId,
          date: dateStr,
          status: 'leave',
          source: 'manual',
          hoursWorked: 0,
          overtimeHours: 0,
          isLate: false,
          lateMinutes: 0,
          markedBy: req.user._id,
          manualReason: `Approved ${updated.leaveType} leave`,
        },
      },
      upsert: true,
    },
  }));
  if (ops.length > 0) {
    await Attendance.bulkWrite(ops);
  }

  await notifyLeaveEvent({
    companyId: req.companyId,
    leave: updated,
    event: 'approved',
    actorUser: req.user,
  });

  return res.json({
    message: 'Leave request approved and marked as Leave in attendance.',
    leave: serializeLeave(updated),
  });
}

// --- Admin & Site Manager: Reject Leave Request (Reason required, first decision is final) ---
export async function rejectLeaveRequest(req, res) {
  const { id } = req.params;
  const { reason } = req.validatedBody;
  assertValidObjectId(id, 'leave request ID');

  const existing = await LeaveRequest.findOne({
    _id: id,
    companyId: req.companyId,
  });
  if (!existing) {
    throw new AppError(404, 'Leave request not found.');
  }

  await assertManagerCanDecide(req, existing);

  if (existing.status !== 'Pending') {
    throw new AppError(
      409,
      `First decision is final. This leave request is already ${existing.status}.`
    );
  }

  const updated = await LeaveRequest.findOneAndUpdate(
    { _id: id, companyId: req.companyId, status: 'Pending' },
    {
      $set: {
        status: 'Rejected',
        decidedBy: req.user._id,
        decidedByRole: req.user.role,
        decidedAt: new Date(),
        rejectionReason: reason,
      },
    },
    { returnDocument: 'after' }
  ).populate(leavePopulate);

  if (!updated) {
    throw new AppError(
      409,
      'First decision is final. This leave request was already decided.'
    );
  }

  await notifyLeaveEvent({
    companyId: req.companyId,
    leave: updated,
    event: 'rejected',
    actorUser: req.user,
  });

  return res.json({
    message: 'Leave request rejected.',
    leave: serializeLeave(updated),
  });
}

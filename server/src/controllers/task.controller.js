import mongoose from 'mongoose';
import Attendance from '../models/attendance.model.js';
import AuditLog from '../models/auditLog.model.js';
import LeaveRequest from '../models/leaveRequest.model.js';
import Site from '../models/site.model.js';
import Task, { TASK_PRIORITIES, TASK_STATUSES } from '../models/task.model.js';
import Worker from '../models/worker.model.js';
import {
  notifyOverdueTaskAlert,
  notifyWorkersForTask,
} from '../services/notification.service.js';
import { AppError } from '../utils/errors.js';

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

function isBeforeStartDateIST(startDate) {
  if (!startDate) return false;
  const todayStr = getISTDateString(new Date());
  const startStr = getISTDateString(new Date(startDate));
  return todayStr < startStr;
}

function assertTaskStartedForStatus(startDate, nextStatus) {
  if (
    (nextStatus === 'In Progress' || nextStatus === 'Completed') &&
    isBeforeStartDateIST(startDate)
  ) {
    const startStr = getISTDateString(new Date(startDate));
    throw new AppError(
      400,
      `Cannot move task to ${nextStatus} before its start date (${startStr}, Asia/Kolkata).`
    );
  }
}

function computeOverdue(task) {
  if (!task.deadline || task.status === 'Completed') {
    return { isOverdue: false, daysOverdue: 0 };
  }
  const todayStr = getISTDateString(new Date());
  const deadlineStr = getISTDateString(new Date(task.deadline));
  if (deadlineStr >= todayStr) {
    return { isOverdue: false, daysOverdue: 0 };
  }
  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
  const deadlineMs = Date.parse(`${deadlineStr}T00:00:00Z`);
  const daysOverdue = Math.max(1, Math.round((todayMs - deadlineMs) / 86400000));
  return { isOverdue: true, daysOverdue };
}

const taskPopulate = [
  { path: 'projectId', select: 'name code status' },
  { path: 'siteId', select: 'name code address assignedManagerId' },
  {
    path: 'assignedWorkerIds',
    select: 'workerCode name phone designation status userId assignedSiteId',
  },
  { path: 'createdBy', select: 'name role' },
  { path: 'completedBy', select: 'name role' },
  { path: 'reopenedBy', select: 'name role' },
];

function serializeTask(task) {
  const projectObj =
    task.projectId && typeof task.projectId === 'object' && task.projectId._id
      ? task.projectId
      : null;
  const siteObj =
    task.siteId && typeof task.siteId === 'object' && task.siteId._id
      ? task.siteId
      : null;
  const workers = (task.assignedWorkerIds || []).map((w) => {
    if (w && typeof w === 'object' && w._id) {
      return {
        id: w._id,
        workerCode: w.workerCode,
        name: w.name,
        phone: w.phone,
        designation: w.designation,
        status: w.status,
        hasLogin: Boolean(w.userId),
      };
    }
    return { id: w };
  });

  const { isOverdue, daysOverdue } = computeOverdue(task);
  const hasStarted = !isBeforeStartDateIST(task.startDate);

  return {
    id: task._id,
    companyId: task.companyId,
    projectId: projectObj ? projectObj._id : task.projectId,
    project: projectObj
      ? { id: projectObj._id, name: projectObj.name, code: projectObj.code }
      : null,
    siteId: siteObj ? siteObj._id : task.siteId,
    site: siteObj
      ? { id: siteObj._id, name: siteObj.name, code: siteObj.code, address: siteObj.address }
      : null,
    title: task.title,
    description: task.description || '',
    assignedWorkerIds: workers.map((w) => w.id),
    assignedWorkers: workers,
    priority: task.priority,
    startDate: task.startDate,
    deadline: task.deadline,
    status: task.status,
    hasStarted,
    isOverdue,
    daysOverdue,
    completedAt: task.completedAt,
    completedBy:
      task.completedBy && typeof task.completedBy === 'object' && task.completedBy._id
        ? { id: task.completedBy._id, name: task.completedBy.name, role: task.completedBy.role }
        : null,
    reopenedAt: task.reopenedAt,
    reopenedBy:
      task.reopenedBy && typeof task.reopenedBy === 'object' && task.reopenedBy._id
        ? { id: task.reopenedBy._id, name: task.reopenedBy.name, role: task.reopenedBy.role }
        : null,
    lastReopenReason: task.lastReopenReason || '',
    createdBy:
      task.createdBy && typeof task.createdBy === 'object' && task.createdBy._id
        ? { id: task.createdBy._id, name: task.createdBy.name, role: task.createdBy.role }
        : null,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

async function getManagerAssignedSiteIds(companyId, userId) {
  const sites = await Site.find({
    companyId,
    assignedManagerId: userId,
    isArchived: false,
  }).select('_id');
  return sites.map((s) => s._id);
}

async function assertSiteAccess({ companyId, siteId, user }) {
  assertValidObjectId(siteId, 'site ID');
  const site = await Site.findOne({
    _id: siteId,
    companyId,
    isArchived: false,
  });
  if (!site) {
    throw new AppError(404, 'Site not found in your company or is archived.');
  }
  if (
    user.role === 'site_manager' &&
    String(site.assignedManagerId) !== String(user._id)
  ) {
    throw new AppError(
      403,
      'Access denied. Site Managers can only manage tasks on their assigned sites.'
    );
  }
  return site;
}

async function validateAssignedWorkers({ companyId, siteId, workerIds }) {
  const uniqueIds = [...new Set((workerIds || []).map((id) => String(id)))];
  if (uniqueIds.length === 0) return [];

  for (const id of uniqueIds) {
    assertValidObjectId(id, 'worker ID');
  }

  const workers = await Worker.find({
    _id: { $in: uniqueIds },
    companyId,
  }).select('_id name workerCode status assignedSiteId');

  if (workers.length !== uniqueIds.length) {
    throw new AppError(
      400,
      'One or more selected workers do not exist in your company.'
    );
  }

  for (const w of workers) {
    if (w.status !== 'active') {
      throw new AppError(
        400,
        `Worker ${w.name} (${w.workerCode}) is inactive and cannot be assigned to a task.`
      );
    }
    if (String(w.assignedSiteId) !== String(siteId)) {
      throw new AppError(
        400,
        `Worker ${w.name} (${w.workerCode}) is not assigned to this site. Assign only active workers from the same site.`
      );
    }
  }

  return uniqueIds;
}

async function writeTaskAudit({
  companyId,
  taskId,
  action,
  user,
  reason,
  oldValue,
  newValue,
  metadata = {},
}) {
  return AuditLog.create({
    companyId,
    entityType: 'task',
    entityId: taskId,
    action,
    performedBy: user._id,
    performedByRole: user.role,
    reason,
    oldValue,
    newValue,
    metadata,
  });
}

// --- Admin / Site Manager: List Tasks ---
export async function listTasks(req, res) {
  const filter = { companyId: req.companyId };

  if (req.user.role === 'site_manager') {
    const allowedSiteIds = await getManagerAssignedSiteIds(
      req.companyId,
      req.user._id
    );
    if (allowedSiteIds.length === 0) {
      return res.json({
        count: 0,
        summary: { total: 0, pending: 0, assigned: 0, inProgress: 0, completed: 0, overdue: 0 },
        tasks: [],
      });
    }
    if (req.query.siteId) {
      const requestedSiteId = String(req.query.siteId);
      assertValidObjectId(requestedSiteId, 'site ID');
      const isAllowed = allowedSiteIds.some(
        (id) => String(id) === requestedSiteId
      );
      if (!isAllowed) {
        throw new AppError(
          403,
          'Access denied. You are not assigned to this site.'
        );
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
    const status = String(req.query.status);
    if (!TASK_STATUSES.includes(status)) {
      throw new AppError(
        400,
        `Status must be one of: ${TASK_STATUSES.join(', ')}.`
      );
    }
    filter.status = status;
  }

  if (req.query.priority) {
    const priority = String(req.query.priority);
    if (!TASK_PRIORITIES.includes(priority)) {
      throw new AppError(
        400,
        `Priority must be one of: ${TASK_PRIORITIES.join(', ')}.`
      );
    }
    filter.priority = priority;
  }

  if (req.query.workerId) {
    assertValidObjectId(String(req.query.workerId), 'worker ID');
    filter.assignedWorkerIds = String(req.query.workerId);
  }

  if (req.query.search && String(req.query.search).trim()) {
    const q = String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { title: { $regex: q, $options: 'i' } },
      { description: { $regex: q, $options: 'i' } },
    ];
  }

  const tasks = await Task.find(filter)
    .populate(taskPopulate)
    .sort({ deadline: 1, createdAt: -1 });

  let serialized = tasks.map(serializeTask);

  const summary = serialized.reduce(
    (acc, t) => {
      acc.total += 1;
      if (t.status === 'Pending') acc.pending += 1;
      else if (t.status === 'Assigned') acc.assigned += 1;
      else if (t.status === 'In Progress') acc.inProgress += 1;
      else if (t.status === 'Completed') acc.completed += 1;
      if (t.isOverdue) acc.overdue += 1;
      return acc;
    },
    { total: 0, pending: 0, assigned: 0, inProgress: 0, completed: 0, overdue: 0 }
  );

  if (String(req.query.overdue) === 'true') {
    serialized = serialized.filter((t) => t.isOverdue);
  }

  return res.json({
    count: serialized.length,
    summary,
    tasks: serialized,
  });
}

// --- Worker: Own Tasks Only ---
export async function getMyTasks(req, res) {
  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  }).select('_id workerCode name designation assignedSiteId');

  if (!worker) {
    throw new AppError(
      404,
      'No worker profile is linked to your account yet. Please contact your Company Admin.'
    );
  }

  const filter = {
    companyId: req.companyId,
    assignedWorkerIds: worker._id,
  };

  if (req.query.status) {
    const status = String(req.query.status);
    if (!TASK_STATUSES.includes(status)) {
      throw new AppError(
        400,
        `Status must be one of: ${TASK_STATUSES.join(', ')}.`
      );
    }
    filter.status = status;
  }

  const tasks = await Task.find(filter)
    .populate(taskPopulate)
    .sort({ deadline: 1, createdAt: -1 });

  const serialized = tasks.map(serializeTask);
  const summary = serialized.reduce(
    (acc, t) => {
      acc.total += 1;
      if (t.status === 'Assigned') acc.assigned += 1;
      else if (t.status === 'In Progress') acc.inProgress += 1;
      else if (t.status === 'Completed') acc.completed += 1;
      if (t.isOverdue) acc.overdue += 1;
      return acc;
    },
    { total: 0, assigned: 0, inProgress: 0, completed: 0, overdue: 0 }
  );

  return res.json({
    count: serialized.length,
    summary,
    worker: {
      id: worker._id,
      workerCode: worker.workerCode,
      name: worker.name,
      designation: worker.designation,
    },
    tasks: serialized,
  });
}

// --- Admin / Manager / Worker: View Single Task ---
export async function getTaskById(req, res) {
  const { id } = req.params;
  assertValidObjectId(id, 'task ID');

  const task = await Task.findOne({
    _id: id,
    companyId: req.companyId,
  }).populate(taskPopulate);

  if (!task) {
    throw new AppError(404, 'Task not found.');
  }

  if (req.user.role === 'site_manager') {
    const managerId = task.siteId?.assignedManagerId;
    if (!managerId || String(managerId) !== String(req.user._id)) {
      throw new AppError(
        403,
        'Access denied. You can only view tasks on your assigned sites.'
      );
    }
  } else if (req.user.role === 'worker') {
    const worker = await Worker.findOne({
      companyId: req.companyId,
      userId: req.user._id,
    }).select('_id');
    const isAssigned =
      worker &&
      (task.assignedWorkerIds || []).some(
        (w) => String(w._id || w) === String(worker._id)
      );
    if (!isAssigned) {
      throw new AppError(
        403,
        'Access denied. You can only view tasks assigned to you.'
      );
    }
  }

  return res.json({ task: serializeTask(task) });
}

async function getApprovedLeaveWarningsForTask({
  companyId,
  workerIds,
  deadline,
}) {
  if (!Array.isArray(workerIds) || workerIds.length === 0 || !deadline) {
    return [];
  }
  const deadlineStr = getISTDateString(new Date(deadline));
  const overlappingLeaves = await LeaveRequest.find({
    companyId,
    workerId: { $in: workerIds },
    status: 'Approved',
    dates: deadlineStr,
  })
    .populate('workerId', 'name workerCode')
    .select('workerId fromDate toDate leaveType');

  return overlappingLeaves.map((l) => {
    const wName = l.workerId?.name || 'Worker';
    const wCode = l.workerId?.workerCode ? ` (${l.workerId.workerCode})` : '';
    const range =
      l.fromDate === l.toDate ? l.fromDate : `${l.fromDate} to ${l.toDate}`;
    return `Warning: ${wName}${wCode} is on approved ${l.leaveType} leave (${range}), which includes this task's deadline (${deadlineStr}).`;
  });
}

// --- Admin / Site Manager: Create Task ---
export async function createTask(req, res) {
  const {
    title,
    description,
    siteId,
    assignedWorkerIds,
    priority,
    startDate,
    deadline,
    status,
  } = req.validatedBody;

  const site = await assertSiteAccess({
    companyId: req.companyId,
    siteId,
    user: req.user,
  });

  const validWorkerIds = await validateAssignedWorkers({
    companyId: req.companyId,
    siteId: site._id,
    workerIds: assignedWorkerIds,
  });

  let resolvedStatus = status;
  if (!resolvedStatus) {
    resolvedStatus = validWorkerIds.length > 0 ? 'Assigned' : 'Pending';
  }
  if (resolvedStatus === 'Assigned' && validWorkerIds.length === 0) {
    throw new AppError(
      400,
      'Assign at least one active worker from this site before marking a task as Assigned.'
    );
  }
  assertTaskStartedForStatus(startDate, resolvedStatus);

  const task = await Task.create({
    companyId: req.companyId,
    projectId: site.projectId,
    siteId: site._id,
    title,
    description: description || '',
    assignedWorkerIds: validWorkerIds,
    priority: priority || 'Medium',
    startDate: new Date(startDate),
    deadline: new Date(deadline),
    status: resolvedStatus,
    completedAt: resolvedStatus === 'Completed' ? new Date() : null,
    completedBy: resolvedStatus === 'Completed' ? req.user._id : null,
    createdBy: req.user._id,
  });

  await task.populate(taskPopulate);

  await notifyWorkersForTask({
    companyId: req.companyId,
    workerIds: task.assignedWorkerIds,
    type: 'task_assigned',
    taskTitle: task.title,
    status: task.status,
  });
  await notifyOverdueTaskAlert({ companyId: req.companyId, task });

  const warnings = await getApprovedLeaveWarningsForTask({
    companyId: req.companyId,
    workerIds: validWorkerIds,
    deadline: task.deadline,
  });

  return res.status(201).json({
    message: 'Task created successfully.',
    warnings,
    task: serializeTask(task),
  });
}

// --- Admin / Site Manager: Update Task ---
export async function updateTask(req, res) {
  const { id } = req.params;
  assertValidObjectId(id, 'task ID');

  const task = await Task.findOne({ _id: id, companyId: req.companyId });
  if (!task) {
    throw new AppError(404, 'Task not found.');
  }

  // Ensure Site Manager has access to the task's current site
  await assertSiteAccess({
    companyId: req.companyId,
    siteId: task.siteId,
    user: req.user,
  });

  const updates = req.validatedBody;

  if (task.status === 'Completed' && updates.status && updates.status !== 'Completed') {
    throw new AppError(
      400,
      'To move a Completed task back to an open status, use the Reopen action with a reason.'
    );
  }

  let targetSiteId = task.siteId;
  let targetProjectId = task.projectId;
  if (updates.siteId && String(updates.siteId) !== String(task.siteId)) {
    const newSite = await assertSiteAccess({
      companyId: req.companyId,
      siteId: updates.siteId,
      user: req.user,
    });
    targetSiteId = newSite._id;
    targetProjectId = newSite.projectId;
  }

  const nextStartDate = updates.startDate
    ? new Date(updates.startDate)
    : task.startDate;
  const nextDeadline = updates.deadline
    ? new Date(updates.deadline)
    : task.deadline;

  if (nextDeadline < nextStartDate) {
    throw new AppError(400, 'Deadline cannot be before start date.');
  }

  const nextWorkerIdsInput =
    updates.assignedWorkerIds !== undefined
      ? updates.assignedWorkerIds
      : task.assignedWorkerIds.map((w) => String(w));

  const validWorkerIds = await validateAssignedWorkers({
    companyId: req.companyId,
    siteId: targetSiteId,
    workerIds: nextWorkerIdsInput,
  });

  if (updates.title !== undefined) task.title = updates.title;
  if (updates.description !== undefined) task.description = updates.description;
  if (updates.priority !== undefined) task.priority = updates.priority;
  task.siteId = targetSiteId;
  task.projectId = targetProjectId;
  task.assignedWorkerIds = validWorkerIds;
  task.startDate = nextStartDate;
  task.deadline = nextDeadline;

  if (updates.status !== undefined) {
    if (updates.status === 'Assigned' && validWorkerIds.length === 0) {
      throw new AppError(
        400,
        'Assign at least one active worker before setting status to Assigned.'
      );
    }
    assertTaskStartedForStatus(nextStartDate, updates.status);
    task.status = updates.status;
    if (updates.status === 'Completed') {
      task.completedAt = task.completedAt || new Date();
      task.completedBy = task.completedBy || req.user._id;
    }
  } else if (task.status === 'Pending' && validWorkerIds.length > 0) {
    task.status = 'Assigned';
  }

  await task.save();
  await task.populate(taskPopulate);

  await notifyWorkersForTask({
    companyId: req.companyId,
    workerIds: task.assignedWorkerIds,
    type: 'task_updated',
    taskTitle: task.title,
    status: task.status,
  });
  await notifyOverdueTaskAlert({ companyId: req.companyId, task });

  const warnings = await getApprovedLeaveWarningsForTask({
    companyId: req.companyId,
    workerIds: validWorkerIds,
    deadline: task.deadline,
  });

  return res.json({
    message: 'Task updated successfully.',
    warnings,
    task: serializeTask(task),
  });
}

// --- Admin / Site Manager / Worker: Update Task Status ---
export async function updateTaskStatus(req, res) {
  const { id } = req.params;
  const { status: nextStatus } = req.validatedBody;
  assertValidObjectId(id, 'task ID');

  const task = await Task.findOne({ _id: id, companyId: req.companyId });
  if (!task) {
    throw new AppError(404, 'Task not found.');
  }

  const prevStatus = task.status;

  if (req.user.role === 'worker') {
    const worker = await Worker.findOne({
      companyId: req.companyId,
      userId: req.user._id,
    }).select('_id');

    const isAssigned =
      worker &&
      (task.assignedWorkerIds || []).some(
        (wId) => String(wId) === String(worker._id)
      );

    if (!isAssigned) {
      throw new AppError(
        403,
        'Access denied. You can only update tasks assigned to you.'
      );
    }

    const allowedWorkerTransition =
      (prevStatus === 'Assigned' && nextStatus === 'In Progress') ||
      (prevStatus === 'In Progress' && nextStatus === 'Completed');

    if (!allowedWorkerTransition) {
      throw new AppError(
        400,
        `Workers can only move a task from Assigned → In Progress → Completed (cannot change from ${prevStatus} to ${nextStatus}).`
      );
    }
  } else {
    // Admin or Site Manager
    await assertSiteAccess({
      companyId: req.companyId,
      siteId: task.siteId,
      user: req.user,
    });

    if (prevStatus === 'Completed' && nextStatus !== 'Completed') {
      throw new AppError(
        400,
        'A Completed task must be reopened with a reason via the Reopen action.'
      );
    }
    if (nextStatus === 'Assigned' && (task.assignedWorkerIds || []).length === 0) {
      throw new AppError(
        400,
        'Assign at least one active worker before marking this task as Assigned.'
      );
    }
  }

  assertTaskStartedForStatus(task.startDate, nextStatus);

  if (prevStatus === nextStatus) {
    await task.populate(taskPopulate);
    return res.json({
      message: `Task is already ${nextStatus}.`,
      task: serializeTask(task),
    });
  }

  task.status = nextStatus;
  if (nextStatus === 'Completed') {
    task.completedAt = new Date();
    task.completedBy = req.user._id;
  }

  await task.save();

  await writeTaskAudit({
    companyId: req.companyId,
    taskId: task._id,
    action: 'task_status_update',
    user: req.user,
    reason: `Changed task status from ${prevStatus} to ${nextStatus}`,
    oldValue: { status: prevStatus },
    newValue: { status: nextStatus },
  });

  await task.populate(taskPopulate);

  if (req.user.role !== 'worker') {
    await notifyWorkersForTask({
      companyId: req.companyId,
      workerIds: task.assignedWorkerIds,
      type: 'task_updated',
      taskTitle: task.title,
      status: task.status,
    });
  }

  return res.json({
    message: `Task moved to ${nextStatus}.`,
    task: serializeTask(task),
  });
}

// --- Admin / Site Manager: Reopen Completed Task (requires reason + audit log) ---
export async function reopenTask(req, res) {
  const { id } = req.params;
  const { reason, targetStatus } = req.validatedBody;
  assertValidObjectId(id, 'task ID');

  const task = await Task.findOne({ _id: id, companyId: req.companyId });
  if (!task) {
    throw new AppError(404, 'Task not found.');
  }

  await assertSiteAccess({
    companyId: req.companyId,
    siteId: task.siteId,
    user: req.user,
  });

  if (task.status !== 'Completed') {
    throw new AppError(400, 'Only a Completed task can be reopened.');
  }

  const nextStatus =
    targetStatus ||
    ((task.assignedWorkerIds || []).length > 0 ? 'In Progress' : 'Pending');

  if (nextStatus === 'Assigned' && (task.assignedWorkerIds || []).length === 0) {
    throw new AppError(
      400,
      'Cannot reopen to Assigned because no workers are assigned to this task.'
    );
  }

  const oldStatus = task.status;
  task.status = nextStatus;
  task.completedAt = null;
  task.completedBy = null;
  task.reopenedAt = new Date();
  task.reopenedBy = req.user._id;
  task.lastReopenReason = reason;

  await task.save();

  await writeTaskAudit({
    companyId: req.companyId,
    taskId: task._id,
    action: 'task_reopen',
    user: req.user,
    reason,
    oldValue: { status: oldStatus },
    newValue: { status: nextStatus, reopenReason: reason },
  });

  await task.populate(taskPopulate);

  await notifyWorkersForTask({
    companyId: req.companyId,
    workerIds: task.assignedWorkerIds,
    type: 'task_updated',
    taskTitle: task.title,
    status: `${nextStatus} (Reopened)`,
  });

  return res.json({
    message: `Task reopened to ${nextStatus}.`,
    task: serializeTask(task),
  });
}

// --- Admin / Site Manager: Rule-Based Worker Suggestions (NO AI) ---
export async function getWorkerSuggestions(req, res) {
  const siteId = req.query.siteId ? String(req.query.siteId) : '';
  const designationQuery = req.query.designation
    ? String(req.query.designation).trim().toLowerCase()
    : '';

  if (!siteId) {
    throw new AppError(400, 'siteId query parameter is required.');
  }

  const site = await assertSiteAccess({
    companyId: req.companyId,
    siteId,
    user: req.user,
  });

  const activeWorkers = await Worker.find({
    companyId: req.companyId,
    assignedSiteId: site._id,
    status: 'active',
  })
    .select('_id workerCode name phone designation workerType userId')
    .sort({ name: 1 });

  if (activeWorkers.length === 0) {
    return res.json({
      siteId: site._id,
      date: getISTDateString(new Date()),
      count: 0,
      suggestions: [],
    });
  }

  const workerIds = activeWorkers.map((w) => w._id);
  const todayIST = getISTDateString(new Date());

  const [attendanceRows, openTaskAgg] = await Promise.all([
    Attendance.find({
      companyId: req.companyId,
      workerId: { $in: workerIds },
      date: todayIST,
    }).select('workerId status'),
    Task.aggregate([
      {
        $match: {
          companyId: new mongoose.Types.ObjectId(req.companyId),
          status: { $in: ['Pending', 'Assigned', 'In Progress'] },
          assignedWorkerIds: { $in: workerIds },
        },
      },
      { $unwind: '$assignedWorkerIds' },
      { $match: { assignedWorkerIds: { $in: workerIds } } },
      {
        $group: {
          _id: '$assignedWorkerIds',
          openTaskCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  const attMap = new Map(
    attendanceRows.map((a) => [String(a.workerId), a.status])
  );
  const openTaskMap = new Map(
    openTaskAgg.map((row) => [String(row._id), row.openTaskCount])
  );

  const suggestions = activeWorkers
    .map((w) => {
      const todayAttendance = attMap.get(String(w._id)) || 'unmarked';
      const openTaskCount = openTaskMap.get(String(w._id)) || 0;
      const designationLower = String(w.designation || '').toLowerCase();
      const designationMatch = designationQuery
        ? designationLower.includes(designationQuery)
        : false;

      let score = 0;
      const reasons = [];

      if (designationQuery) {
        if (designationMatch) {
          score += 40;
          reasons.push(`Matches "${req.query.designation}"`);
        }
      }

      if (todayAttendance === 'present') {
        score += 35;
        reasons.push('Present today');
      } else if (todayAttendance === 'half_day') {
        score += 20;
        reasons.push('Half day today');
      } else if (todayAttendance === 'unmarked') {
        score += 5;
        reasons.push('Attendance unmarked today');
      } else {
        score -= 30;
        reasons.push('Absent today');
      }

      const loadScore = Math.max(0, 25 - openTaskCount * 8);
      score += loadScore;
      reasons.push(
        openTaskCount === 0
          ? 'No open tasks'
          : `${openTaskCount} open task${openTaskCount === 1 ? '' : 's'}`
      );

      return {
        id: w._id,
        workerCode: w.workerCode,
        name: w.name,
        phone: w.phone,
        designation: w.designation,
        hasLogin: Boolean(w.userId),
        todayAttendance,
        openTaskCount,
        designationMatch,
        score,
        reasons,
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.openTaskCount !== b.openTaskCount) return a.openTaskCount - b.openTaskCount;
      return a.name.localeCompare(b.name);
    });

  return res.json({
    siteId: site._id,
    siteName: site.name,
    date: todayIST,
    count: suggestions.length,
    suggestions,
  });
}

// --- Admin / Site Manager: Task Audit Logs ---
export async function getTaskAuditLogs(req, res) {
  const { id } = req.params;
  assertValidObjectId(id, 'task ID');

  const task = await Task.findOne({ _id: id, companyId: req.companyId });
  if (!task) {
    throw new AppError(404, 'Task not found.');
  }

  await assertSiteAccess({
    companyId: req.companyId,
    siteId: task.siteId,
    user: req.user,
  });

  const logs = await AuditLog.find({
    companyId: req.companyId,
    entityType: 'task',
    entityId: task._id,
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
            role: l.performedBy.role,
          }
        : null,
      createdAt: l.createdAt,
    })),
  });
}

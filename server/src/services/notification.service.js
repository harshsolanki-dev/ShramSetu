import Notification from '../models/notification.model.js';
import Site from '../models/site.model.js';
import Task from '../models/task.model.js';
import User from '../models/user.model.js';
import Worker from '../models/worker.model.js';
import { emitToUser } from '../config/socket.js';

function getISTDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

async function getActiveAdminIds(companyId) {
  const admins = await User.find({
    companyId,
    role: 'company_admin',
    isActive: true,
  }).select('_id');
  return admins.map((a) => String(a._id));
}

async function getAssignedManagerIdForSite(companyId, siteId) {
  if (!siteId) return null;
  const site = await Site.findOne({ _id: siteId, companyId }).select(
    'assignedManagerId'
  );
  if (!site?.assignedManagerId) return null;
  const mgr = await User.findOne({
    _id: site.assignedManagerId,
    companyId,
    role: 'site_manager',
    isActive: true,
  }).select('_id');
  return mgr ? String(mgr._id) : null;
}

/**
 * Safe notification creator & real-time emitter.
 * NEVER throws — a failed notification must NEVER break the main action!
 */
export async function createAndEmitNotifications({
  companyId,
  recipientIds = [],
  type,
  title,
  message,
  link = '',
  dedupeKey = null,
}) {
  try {
    const uniqueIds = [...new Set(recipientIds.filter(Boolean).map(String))];
    if (uniqueIds.length === 0) return [];

    // Ensure every recipient is an active user in the SAME company
    const activeUsers = await User.find({
      _id: { $in: uniqueIds },
      companyId,
      isActive: true,
    }).select('_id');

    const created = [];
    for (const u of activeUsers) {
      try {
        if (dedupeKey) {
          const exists = await Notification.exists({
            companyId,
            recipientId: u._id,
            dedupeKey,
          });
          if (exists) continue;
        }

        const doc = await Notification.create({
          companyId,
          recipientId: u._id,
          type,
          title,
          message,
          link,
          dedupeKey: dedupeKey || null,
        });

        const payload = doc.toJSON();
        emitToUser(u._id, 'notification:new', payload);
        created.push(payload);
      } catch (err) {
        // Ignore duplicate-key race on dedupeKey; log anything else silently
        if (err?.code !== 11000) {
          console.error('[NOTIFICATION ERROR]', err.message);
        }
      }
    }
    return created;
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
    return [];
  }
}

// --- WORKER NOTIFICATIONS ---

export async function notifyWorkersForTask({
  companyId,
  workerIds = [],
  type = 'task_assigned',
  taskTitle,
  status,
}) {
  try {
    if (!workerIds.length) return;
    const workers = await Worker.find({
      _id: { $in: workerIds },
      companyId,
      userId: { $ne: null },
    }).select('userId');
    const recipientIds = workers.map((w) => w.userId);
    await createAndEmitNotifications({
      companyId,
      recipientIds,
      type,
      title: type === 'task_assigned' ? 'New Task Assigned' : 'Task Updated',
      message:
        type === 'task_assigned'
          ? `You have been assigned to "${taskTitle}".`
          : `Task "${taskTitle}" was updated${status ? ` (${status})` : ''}.`,
      link: '/worker/tasks',
    });
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
  }
}

export async function notifyWorkerAttendanceMarked({
  companyId,
  workerId,
  date,
  status,
}) {
  try {
    const worker = await Worker.findOne({ _id: workerId, companyId }).select('userId');
    if (!worker?.userId) return;
    const label = status === 'half_day' ? 'Half Day' : status === 'present' ? 'Present' : 'Absent';
    await createAndEmitNotifications({
      companyId,
      recipientIds: [worker.userId],
      type: 'attendance_marked',
      title: 'Attendance Marked',
      message: `Your attendance for ${date} was marked as ${label}.`,
      link: '/worker/attendance',
    });
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
  }
}

export async function notifyWorkerPayrollApproved({ companyId, workerId, month }) {
  try {
    const worker = await Worker.findOne({ _id: workerId, companyId }).select('userId');
    if (!worker?.userId) return;
    await createAndEmitNotifications({
      companyId,
      recipientIds: [worker.userId],
      type: 'payroll_approved',
      title: 'Salary Slip Approved',
      message: `Your salary slip for ${month} has been approved and is ready to download.`,
      link: '/worker/slips',
    });
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
  }
}

export async function notifyWorkerAdvanceDecision({
  companyId,
  workerId,
  approved,
  amount,
  reason = '',
}) {
  try {
    const worker = await Worker.findOne({ _id: workerId, companyId }).select('userId');
    if (!worker?.userId) return;
    await createAndEmitNotifications({
      companyId,
      recipientIds: [worker.userId],
      type: approved ? 'advance_approved' : 'advance_rejected',
      title: approved ? 'Advance Approved' : 'Advance Rejected',
      message: approved
        ? `Your salary advance of ₹${Number(amount).toLocaleString('en-IN')} has been approved.`
        : `Your salary advance request was rejected${reason ? `: ${reason}` : '.'}`,
      link: '/worker/advances',
    });
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
  }
}

export async function notifyWorkerPaymentRecorded({
  companyId,
  workerId,
  amount,
  salaryMonth,
  paymentMethod,
}) {
  try {
    const worker = await Worker.findOne({ _id: workerId, companyId }).select('userId');
    if (!worker?.userId) return;
    await createAndEmitNotifications({
      companyId,
      recipientIds: [worker.userId],
      type: 'payment_recorded',
      title: 'Salary Payment Recorded',
      message: `A salary payment of ₹${Number(amount).toLocaleString('en-IN')} (${paymentMethod}) for ${salaryMonth} has been recorded.`,
      link: '/worker/advances',
    });
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
  }
}

// --- ADMIN (AND ASSIGNED SITE MANAGER WHERE NON-FINANCIAL) NOTIFICATIONS ---

// Strictly ADMIN ONLY (no money notifications for Site Manager!)
export async function notifyAdminsAdvanceRequested({
  companyId,
  workerName,
  amountRequested,
  salaryMonth,
}) {
  try {
    const adminIds = await getActiveAdminIds(companyId);
    await createAndEmitNotifications({
      companyId,
      recipientIds: adminIds,
      type: 'advance_requested',
      title: 'New Advance Request',
      message: `${workerName} requested ₹${Number(amountRequested).toLocaleString('en-IN')} advance for ${salaryMonth}.`,
      link: '/admin/payroll/advances',
    });
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
  }
}

// Deduplicated low-stock alert for Admins + assigned Site Manager (NO prices!)
export async function notifyLowStockAlert({
  companyId,
  siteId,
  siteName,
  materialId,
  materialName,
  unit,
  quantity,
  minStockLevel,
}) {
  try {
    const todayIST = getISTDateString(new Date());
    const dedupeKey = `low_stock:${siteId}:${materialId}:${todayIST}`;
    const msg = `${materialName} at ${siteName} is low (${quantity} ${unit}, min ${minStockLevel} ${unit}).`;

    const [adminIds, managerId] = await Promise.all([
      getActiveAdminIds(companyId),
      getAssignedManagerIdForSite(companyId, siteId),
    ]);

    await Promise.all([
      createAndEmitNotifications({
        companyId,
        recipientIds: adminIds,
        type: 'low_stock',
        title: 'Low Stock Warning',
        message: msg,
        link: '/admin/inventory',
        dedupeKey,
      }),
      managerId
        ? createAndEmitNotifications({
            companyId,
            recipientIds: [managerId],
            type: 'low_stock',
            title: 'Low Stock Warning',
            message: msg,
            link: '/manager/inventory',
            dedupeKey,
          })
        : null,
    ]);
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
  }
}

// Deduplicated overdue-task alert for Admins + assigned Site Manager
export async function notifyOverdueTaskAlert({ companyId, task }) {
  try {
    if (!task || task.status === 'Completed' || !task.deadline) return;
    const todayIST = getISTDateString(new Date());
    const deadlineStr = getISTDateString(new Date(task.deadline));
    if (deadlineStr >= todayIST) return;

    const dedupeKey = `overdue_task:${task._id}:${todayIST}`;
    const siteName = task.siteId?.name || 'site';
    const msg = `Task "${task.title}" at ${siteName} is overdue (deadline: ${deadlineStr}).`;

    const [adminIds, managerId] = await Promise.all([
      getActiveAdminIds(companyId),
      getAssignedManagerIdForSite(companyId, task.siteId?._id || task.siteId),
    ]);

    await Promise.all([
      createAndEmitNotifications({
        companyId,
        recipientIds: adminIds,
        type: 'task_overdue',
        title: 'Overdue Task Alert',
        message: msg,
        link: '/admin/tasks',
        dedupeKey,
      }),
      managerId
        ? createAndEmitNotifications({
            companyId,
            recipientIds: [managerId],
            type: 'task_overdue',
            title: 'Overdue Task Alert',
            message: msg,
            link: '/manager/tasks',
            dedupeKey,
          })
        : null,
    ]);
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
  }
}

export async function sweepOverdueTasksForCompany(companyId) {
  try {
    const todayIST = getISTDateString(new Date());
    const openTasks = await Task.find({
      companyId,
      status: { $ne: 'Completed' },
    })
      .populate('siteId', 'name')
      .select('_id title siteId deadline status')
      .limit(50);

    for (const t of openTasks) {
      if (t.deadline && getISTDateString(new Date(t.deadline)) < todayIST) {
        await notifyOverdueTaskAlert({ companyId, task: t });
      }
    }
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
  }
}

// New safety incident alert for Admins + assigned Site Manager
export async function notifySafetyIncidentCreated({
  companyId,
  siteId,
  siteName,
  severity,
  description,
}) {
  try {
    const shortDesc = String(description || '').slice(0, 100);
    const msg = `[${severity}] Safety incident at ${siteName}: ${shortDesc}`;

    const [adminIds, managerId] = await Promise.all([
      getActiveAdminIds(companyId),
      getAssignedManagerIdForSite(companyId, siteId),
    ]);

    await Promise.all([
      createAndEmitNotifications({
        companyId,
        recipientIds: adminIds,
        type: 'safety_incident',
        title: 'New Safety Incident',
        message: msg,
        link: '/admin/safety',
      }),
      managerId
        ? createAndEmitNotifications({
            companyId,
            recipientIds: [managerId],
            type: 'safety_incident',
            title: 'New Safety Incident',
            message: msg,
            link: '/manager/safety',
          })
        : null,
    ]);
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
  }
}

// --- SITE PROBLEM REPORTING NOTIFICATIONS (Module: Problem Reports) ---

export async function getProblemParticipantUserIds({ companyId, report }) {
  const siteId = report.siteId?._id || report.siteId;
  const [adminIds, managerId] = await Promise.all([
    getActiveAdminIds(companyId),
    getAssignedManagerIdForSite(companyId, siteId),
  ]);

  const ids = new Set(adminIds);
  if (managerId) ids.add(managerId);
  const reporterId = report.reportedByUserId?._id || report.reportedByUserId;
  if (reporterId) ids.add(String(reporterId));
  const assigneeUid = report.currentAssigneeUserId?._id || report.currentAssigneeUserId;
  if (assigneeUid) ids.add(String(assigneeUid));

  return {
    allIds: [...ids],
    adminIds,
    managerId,
    reporterId: reporterId ? String(reporterId) : null,
    assigneeUid: assigneeUid ? String(assigneeUid) : null,
  };
}

export async function notifyProblemEvent({
  companyId,
  report,
  type,
  title,
  message,
  excludeUserId = null,
}) {
  try {
    const { adminIds, managerId, reporterId, assigneeUid } =
      await getProblemParticipantUserIds({ companyId, report });
    const exclude = excludeUserId ? String(excludeUserId) : null;

    const adminTargets = adminIds.filter((id) => id !== exclude);
    const workerTargets = [reporterId, assigneeUid].filter(
      (id) =>
        id &&
        id !== exclude &&
        id !== managerId &&
        !adminIds.includes(id)
    );
    const managerTarget =
      managerId && managerId !== exclude && !adminIds.includes(managerId)
        ? [managerId]
        : [];

    await Promise.all([
      adminTargets.length > 0
        ? createAndEmitNotifications({
            companyId,
            recipientIds: adminTargets,
            type,
            title,
            message,
            link: '/admin/problems',
          })
        : null,
      managerTarget.length > 0
        ? createAndEmitNotifications({
            companyId,
            recipientIds: managerTarget,
            type,
            title,
            message,
            link: '/manager/problems',
          })
        : null,
      workerTargets.length > 0
        ? createAndEmitNotifications({
            companyId,
            recipientIds: workerTargets,
            type,
            title,
            message,
            link: '/worker/problems',
          })
        : null,
    ]);
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
  }
}

export async function notifyLeaveEvent({ companyId, leave, event, actorUser }) {
  try {
    const leaveId = String(leave._id || leave.id);
    const workerName = leave.workerId?.name || 'Worker';
    const workerUserId = leave.workerId?.userId || leave.userId || null;
    const siteId = leave.siteId?._id || leave.siteId;
    const siteName = leave.siteId?.name || 'Site';
    const dateRange =
      leave.fromDate === leave.toDate
        ? leave.fromDate
        : `${leave.fromDate} to ${leave.toDate}`;

    const [adminIds, managerId] = await Promise.all([
      getActiveAdminIds(companyId),
      getAssignedManagerIdForSite(companyId, siteId),
    ]);

    if (event === 'requested') {
      const title = 'New Leave Request';
      const message = `${workerName} requested ${leave.leaveType} leave (${dateRange}) at ${siteName}.`;
      const tasks = [];
      if (adminIds.length > 0) {
        tasks.push(
          createAndEmitNotifications({
            companyId,
            recipientIds: adminIds,
            type: 'leave_requested',
            title,
            message,
            link: `/admin/leaves?highlight=${leaveId}`,
          })
        );
      }
      if (managerId && !adminIds.includes(managerId)) {
        tasks.push(
          createAndEmitNotifications({
            companyId,
            recipientIds: [managerId],
            type: 'leave_requested',
            title,
            message,
            link: `/manager/leaves?highlight=${leaveId}`,
          })
        );
      }
      await Promise.all(tasks);
      return;
    }

    if (event === 'cancelled') {
      const title = 'Leave Request Cancelled';
      const message = `${workerName} cancelled their ${leave.leaveType} leave request (${dateRange}) at ${siteName}.`;
      const tasks = [];
      if (adminIds.length > 0) {
        tasks.push(
          createAndEmitNotifications({
            companyId,
            recipientIds: adminIds,
            type: 'leave_cancelled',
            title,
            message,
            link: `/admin/leaves?highlight=${leaveId}`,
          })
        );
      }
      if (managerId && !adminIds.includes(managerId)) {
        tasks.push(
          createAndEmitNotifications({
            companyId,
            recipientIds: [managerId],
            type: 'leave_cancelled',
            title,
            message,
            link: `/manager/leaves?highlight=${leaveId}`,
          })
        );
      }
      await Promise.all(tasks);
      return;
    }

    if (event === 'approved' || event === 'rejected') {
      const isApproved = event === 'approved';
      const type = isApproved ? 'leave_approved' : 'leave_rejected';
      const title = isApproved ? 'Leave Request Approved' : 'Leave Request Rejected';
      const workerMsg = isApproved
        ? `Your ${leave.leaveType} leave (${dateRange}) was approved by ${actorUser?.name || 'Supervisor'}.`
        : `Your ${leave.leaveType} leave (${dateRange}) was rejected. Reason: ${leave.rejectionReason || 'Not specified'}`;

      const tasks = [];
      if (workerUserId) {
        tasks.push(
          createAndEmitNotifications({
            companyId,
            recipientIds: [String(workerUserId)],
            type,
            title,
            message: workerMsg,
            link: `/worker/leaves?highlight=${leaveId}`,
          })
        );
      }

      // If a Site Manager decided, notify Company Admin(s) too
      if (actorUser?.role === 'site_manager' && adminIds.length > 0) {
        const adminMsg = `Site Manager ${actorUser.name} ${event} ${workerName}'s ${leave.leaveType} leave (${dateRange}) at ${siteName}.`;
        tasks.push(
          createAndEmitNotifications({
            companyId,
            recipientIds: adminIds,
            type,
            title: `Manager ${isApproved ? 'Approved' : 'Rejected'} Leave`,
            message: adminMsg,
            link: `/admin/leaves?highlight=${leaveId}`,
          })
        );
      }
      await Promise.all(tasks);
    }
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
  }
}

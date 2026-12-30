import mongoose from 'mongoose';
import Notification from '../models/notification.model.js';
import { sweepOverdueTasksForCompany } from '../services/notification.service.js';
import { AppError } from '../utils/errors.js';

function assertValidObjectId(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid notification ID.');
  }
}

// GET /api/notifications — strictly current user's own notifications
export async function listMyNotifications(req, res) {
  // For Admin or Manager, run lightweight deduplicated overdue-task check
  if (req.user.role === 'company_admin' || req.user.role === 'site_manager') {
    await sweepOverdueTasksForCompany(req.companyId);
  }

  const [notifications, unreadCount] = await Promise.all([
    Notification.find({
      companyId: req.companyId,
      recipientId: req.user._id,
    })
      .sort({ createdAt: -1 })
      .limit(50),
    Notification.countDocuments({
      companyId: req.companyId,
      recipientId: req.user._id,
      isRead: false,
    }),
  ]);

  return res.json({
    unreadCount,
    count: notifications.length,
    notifications: notifications.map((n) => n.toJSON()),
  });
}

// GET /api/notifications/:id — strictly own notification only (403 if belongs to someone else)
export async function getMyNotificationById(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const notif = await Notification.findById(id);
  if (!notif) {
    throw new AppError(404, 'Notification not found.');
  }

  if (
    String(notif.companyId) !== String(req.companyId) ||
    String(notif.recipientId) !== String(req.user._id)
  ) {
    throw new AppError(
      403,
      'Access denied. You can only view your own notifications.'
    );
  }

  return res.json({ notification: notif.toJSON() });
}

// PATCH /api/notifications/:id/read — strictly own notification only
export async function markNotificationRead(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const notif = await Notification.findById(id);
  if (!notif) {
    throw new AppError(404, 'Notification not found.');
  }

  if (
    String(notif.companyId) !== String(req.companyId) ||
    String(notif.recipientId) !== String(req.user._id)
  ) {
    throw new AppError(
      403,
      'Access denied. You can only update your own notifications.'
    );
  }

  if (!notif.isRead) {
    notif.isRead = true;
    notif.readAt = new Date();
    await notif.save();
  }

  const unreadCount = await Notification.countDocuments({
    companyId: req.companyId,
    recipientId: req.user._id,
    isRead: false,
  });

  return res.json({
    message: 'Notification marked as read.',
    unreadCount,
    notification: notif.toJSON(),
  });
}

// PATCH /api/notifications/read-all — marks all of current user's notifications read
export async function markAllNotificationsRead(req, res) {
  await Notification.updateMany(
    {
      companyId: req.companyId,
      recipientId: req.user._id,
      isRead: false,
    },
    { $set: { isRead: true, readAt: new Date() } }
  );

  return res.json({
    message: 'All notifications marked as read.',
    unreadCount: 0,
  });
}

import mongoose from 'mongoose';

export const NOTIFICATION_TYPES = [
  'task_assigned',
  'task_updated',
  'task_overdue',
  'attendance_marked',
  'payroll_approved',
  'advance_requested',
  'advance_approved',
  'advance_rejected',
  'payment_recorded',
  'low_stock',
  'safety_incident',
  'problem_reported',
  'problem_assigned',
  'problem_status_updated',
  'problem_message',
  'problem_resolved',
  'problem_closed',
  'leave_requested',
  'leave_approved',
  'leave_rejected',
  'leave_cancelled',
];

const notificationSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Company ID is required'],
      index: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Recipient is required'],
      index: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: [400, 'Message cannot exceed 400 characters'],
    },
    link: {
      type: String,
      trim: true,
      default: '',
      maxlength: [200, 'Link cannot exceed 200 characters'],
    },
    // Prevents duplicate alerts (e.g., low_stock:<siteId>:<materialId>:<date>, overdue_task:<taskId>)
    dedupeKey: {
      type: String,
      default: null,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ companyId: 1, recipientId: 1, createdAt: -1 });
notificationSchema.index({ companyId: 1, recipientId: 1, isRead: 1 });
notificationSchema.index(
  { companyId: 1, recipientId: 1, dedupeKey: 1 },
  {
    unique: true,
    partialFilterExpression: { dedupeKey: { $type: 'string' } },
  }
);

notificationSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const Notification = mongoose.model('Notification', notificationSchema);

export default Notification;

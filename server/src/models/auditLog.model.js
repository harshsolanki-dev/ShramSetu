import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Company ID is required'],
      index: true,
    },
    entityType: {
      type: String,
      required: true,
      trim: true,
      default: 'attendance',
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    action: {
      type: String,
      required: true,
      enum: [
        'manual_mark',
        'manual_update',
        'payroll_generate',
        'payroll_recalculate',
        'payroll_adjustment_add',
        'payroll_adjustment_remove',
        'payroll_approve',
        'payroll_reopen',
        'payroll_settings_update',
        'advance_request',
        'advance_approve',
        'advance_reject',
        'advance_pay',
        'advance_override',
        'advance_carry_forward',
        'salary_payment_record',
        'salary_payment_reverse',
        'task_reopen',
        'task_status_update',
        'inventory_transaction_record',
        'inventory_transaction_reverse',
      ],
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    performedByRole: {
      type: String,
      required: true,
    },
    reason: {
      type: String,
      required: [true, 'Reason is required for audit logs'],
      trim: true,
      minlength: [3, 'Reason must be at least 3 characters'],
      maxlength: [300, 'Reason cannot exceed 300 characters'],
    },
    oldValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

auditLogSchema.index({ companyId: 1, entityType: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ companyId: 1, createdAt: -1 });

auditLogSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const AuditLog = mongoose.model('AuditLog', auditLogSchema);

export default AuditLog;

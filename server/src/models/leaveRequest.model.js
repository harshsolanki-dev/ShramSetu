import mongoose from 'mongoose';

export const LEAVE_TYPES = ['Sick', 'Personal', 'Emergency', 'Other'];
export const LEAVE_STATUSES = ['Pending', 'Approved', 'Rejected', 'Cancelled'];

const leaveRequestSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Company ID is required'],
      index: true,
    },
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Worker',
      required: [true, 'Worker ID is required'],
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    siteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Site',
      required: [true, 'Site ID is required'],
      index: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project ID is required'],
    },
    fromDate: {
      type: String,
      required: [true, 'From date is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'From date must be YYYY-MM-DD'],
    },
    toDate: {
      type: String,
      required: [true, 'To date is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'To date must be YYYY-MM-DD'],
    },
    // Expanded inclusive YYYY-MM-DD dates for fast overlap & attendance checks
    dates: {
      type: [String],
      required: true,
      default: [],
    },
    totalDays: {
      type: Number,
      required: true,
      min: 1,
    },
    leaveType: {
      type: String,
      enum: LEAVE_TYPES,
      required: [true, 'Leave type is required'],
    },
    reason: {
      type: String,
      required: [true, 'Reason is required'],
      trim: true,
      minlength: [3, 'Reason must be at least 3 characters'],
      maxlength: [500, 'Reason cannot exceed 500 characters'],
    },
    status: {
      type: String,
      enum: LEAVE_STATUSES,
      default: 'Pending',
      index: true,
    },
    decidedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    decidedByRole: {
      type: String,
      default: '',
    },
    decidedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: [400, 'Rejection reason cannot exceed 400 characters'],
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

leaveRequestSchema.index({ companyId: 1, workerId: 1, status: 1, fromDate: -1 });
leaveRequestSchema.index({ companyId: 1, siteId: 1, status: 1, fromDate: -1 });
leaveRequestSchema.index({ companyId: 1, workerId: 1, dates: 1 });
leaveRequestSchema.index({ companyId: 1, status: 1, dates: 1 });

leaveRequestSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const LeaveRequest = mongoose.model('LeaveRequest', leaveRequestSchema);

export default LeaveRequest;

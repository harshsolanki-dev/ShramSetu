import mongoose from 'mongoose';

export const ADVANCE_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'PAID'];
export const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Carry Forward'];

const advancePaymentSchema = new mongoose.Schema(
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
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
      index: true,
    },
    siteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Site',
      default: null,
    },
    amountRequested: {
      type: Number,
      required: [true, 'Requested advance amount is required'],
      min: [1, 'Requested amount must be at least 1'],
    },
    amountApproved: {
      type: Number,
      default: null,
      min: [0, 'Approved amount cannot be negative'],
    },
    amountPaid: {
      type: Number,
      default: 0,
      min: [0, 'Paid amount cannot be negative'],
    },
    reason: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Reason cannot exceed 300 characters'],
    },
    requestDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    // YYYY-MM in Asia/Kolkata
    salaryMonth: {
      type: String,
      required: [true, 'Salary month is required'],
      match: [/^\d{4}-\d{2}$/, 'Salary month must be YYYY-MM'],
      index: true,
    },
    status: {
      type: String,
      enum: ADVANCE_STATUSES,
      default: 'PENDING',
      index: true,
    },
    // Balance snapshot at request & approval time for auditability
    requestedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Rejection reason cannot exceed 300 characters'],
    },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    // Admin override flag when approved amount exceeds available salary balance
    overrideApproved: {
      type: Boolean,
      default: false,
    },
    overrideReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Override reason cannot exceed 300 characters'],
    },
    // Actual payout metadata (populated ONLY when status becomes PAID)
    paymentDate: {
      type: Date,
      default: null,
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      default: null,
    },
    transactionReference: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'Transaction reference cannot exceed 100 characters'],
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    // Links to the APPROVED payroll record where this advance was locked/deducted
    // Prevents deducting the same advance twice across payroll records.
    deductedInPayrollId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payroll',
      default: null,
      index: true,
    },
    paidAfterPayrollApproval: {
      type: Boolean,
      default: false,
    },
    carriedForwardFromMonth: {
      type: String,
      default: null,
    },
    carriedForwardFromPayrollId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payroll',
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

advancePaymentSchema.index({ companyId: 1, workerId: 1, salaryMonth: 1, status: 1 });
advancePaymentSchema.index({ companyId: 1, salaryMonth: 1, status: 1 });
advancePaymentSchema.index({ companyId: 1, projectId: 1, salaryMonth: 1 });
advancePaymentSchema.index(
  { companyId: 1, transactionReference: 1 },
  {
    unique: true,
    partialFilterExpression: {
      transactionReference: { $type: 'string', $gt: '' },
    },
  }
);

advancePaymentSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const AdvancePayment = mongoose.model('AdvancePayment', advancePaymentSchema);

export default AdvancePayment;

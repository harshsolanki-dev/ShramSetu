import mongoose from 'mongoose';

export const TRANSACTION_TYPES = [
  'salary_payment',
  'salary_reversal',
  'advance',
  'bonus',
  'deduction',
  'refund',
];

export const SALARY_PAYMENT_METHODS = ['Cash', 'Bank Transfer', 'UPI'];
export const TRANSACTION_STATUSES = ['completed', 'reversed'];

const transactionSchema = new mongoose.Schema(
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
    },
    siteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Site',
      default: null,
    },
    payrollId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payroll',
      default: null,
      index: true,
    },
    salaryMonth: {
      type: String,
      default: '',
    },
    type: {
      type: String,
      enum: TRANSACTION_TYPES,
      required: [true, 'Transaction type is required'],
      index: true,
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.01, 'Amount must be greater than 0'],
    },
    paymentMethod: {
      type: String,
      enum: SALARY_PAYMENT_METHODS,
      required: [true, 'Payment method is required'],
    },
    referenceNumber: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'Reference number cannot exceed 100 characters'],
    },
    idempotencyKey: {
      type: String,
      trim: true,
      default: null,
    },
    transactionDate: {
      type: Date,
      required: [true, 'Transaction date is required'],
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Notes cannot exceed 300 characters'],
    },
    status: {
      type: String,
      enum: TRANSACTION_STATUSES,
      default: 'completed',
      index: true,
    },
    // Reversal metadata — wrong payments are reversed with a reason, NEVER deleted
    reversedAt: { type: Date, default: null },
    reversedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reversalReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Reversal reason cannot exceed 300 characters'],
    },
    reversalTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
    reversesTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

transactionSchema.index({ companyId: 1, workerId: 1, transactionDate: -1 });
transactionSchema.index({ companyId: 1, payrollId: 1, type: 1, status: 1 });
transactionSchema.index(
  { companyId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      idempotencyKey: { $type: 'string', $gt: '' },
    },
  }
);

transactionSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const Transaction = mongoose.model('Transaction', transactionSchema);

export default Transaction;

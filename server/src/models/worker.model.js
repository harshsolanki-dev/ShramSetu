import mongoose from 'mongoose';

export const WORKER_TYPES = ['monthly', 'daily'];
export const WORKER_STATUSES = ['active', 'inactive'];

const wageHistoryEntrySchema = new mongoose.Schema(
  {
    workerType: {
      type: String,
      enum: WORKER_TYPES,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [0.01, 'Wage amount must be positive'],
    },
    effectiveFrom: {
      type: Date,
      required: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [200, 'Notes cannot exceed 200 characters'],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

const workerSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Company ID is required'],
      index: true,
    },
    workerCode: {
      type: String,
      required: [true, 'Worker code is required'],
      uppercase: true,
      trim: true,
      maxlength: [30, 'Worker code cannot exceed 30 characters'],
    },
    name: {
      type: String,
      required: [true, 'Worker name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      maxlength: [20, 'Phone cannot exceed 20 characters'],
    },
    address: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Address cannot exceed 300 characters'],
    },
    designation: {
      type: String,
      required: [true, 'Designation is required'],
      trim: true,
      minlength: [2, 'Designation must be at least 2 characters'],
      maxlength: [80, 'Designation cannot exceed 80 characters'],
    },
    joiningDate: {
      type: Date,
      required: [true, 'Joining date is required'],
    },
    workerType: {
      type: String,
      enum: {
        values: WORKER_TYPES,
        message: 'Worker type must be monthly or daily',
      },
      required: [true, 'Worker type is required'],
    },
    wageAmount: {
      type: Number,
      required: [true, 'Wage / salary amount is required'],
      min: [0.01, 'Wage / salary must be greater than 0'],
    },
    wageHistory: {
      type: [wageHistoryEntrySchema],
      default: [],
    },
    // Project is always derived from the assigned site.
    assignedSiteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Site',
      required: [true, 'Assigned site is required'],
      index: true,
    },
    // Optional login link: a worker can exist without a smartphone or email.
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    status: {
      type: String,
      enum: {
        values: WORKER_STATUSES,
        message: 'Status must be active or inactive',
      },
      default: 'active',
    },
    deactivatedAt: {
      type: Date,
      default: null,
    },
    deactivatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

workerSchema.index({ companyId: 1, workerCode: 1 }, { unique: true });
workerSchema.index({ companyId: 1, phone: 1 }, { unique: true });
workerSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: 'objectId' } } }
);
workerSchema.index({ companyId: 1, assignedSiteId: 1, status: 1 });
workerSchema.index({ companyId: 1, workerType: 1, status: 1 });

workerSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const Worker = mongoose.model('Worker', workerSchema);

export default Worker;

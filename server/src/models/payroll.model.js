import mongoose from 'mongoose';

export const PAYROLL_STATUSES = ['draft', 'approved'];
export const PAYMENT_STATUSES = ['unpaid', 'partly_paid', 'paid'];
export const ADJUSTMENT_TYPES = ['bonus', 'deduction'];

const adjustmentSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ADJUSTMENT_TYPES,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [0.01, 'Adjustment amount must be greater than 0'],
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      minlength: [3, 'Reason must be at least 3 characters'],
      maxlength: [200, 'Reason cannot exceed 200 characters'],
    },
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

const rateUsedSchema = new mongoose.Schema(
  {
    workerType: { type: String, enum: ['daily', 'monthly'], required: true },
    amount: { type: Number, required: true },
    effectiveFrom: { type: String, required: true },
  },
  { _id: false }
);

const dailyBreakdownSchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    dayOfWeek: { type: Number, required: true },
    category: {
      type: String,
      enum: [
        'not_joined',
        'weekly_off',
        'holiday',
        'present',
        'half_day',
        'absent',
        'unmarked',
      ],
      required: true,
    },
    workerType: { type: String, enum: ['daily', 'monthly'], required: true },
    rateAmount: { type: Number, required: true },
    perDayRate: { type: Number, required: true },
    payableUnits: { type: Number, required: true },
    amount: { type: Number, required: true },
    missingCheckOut: { type: Boolean, default: false },
    isLate: { type: Boolean, default: false },
  },
  { _id: false }
);

const payrollSchema = new mongoose.Schema(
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
    month: {
      type: String,
      required: [true, 'Payroll month is required'],
      match: [/^\d{4}-\d{2}$/, 'Month must be YYYY-MM'],
      index: true,
    },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },

    // Frozen worker & wage snapshots
    workerSnapshot: {
      name: { type: String, required: true },
      workerCode: { type: String, required: true },
      designation: { type: String, required: true },
      workerType: { type: String, enum: ['daily', 'monthly'], required: true },
      joiningDate: { type: Date, required: true },
      siteName: { type: String, default: '' },
      projectName: { type: String, default: '' },
    },
    wageTypeSnapshot: {
      type: String,
      enum: ['daily', 'monthly'],
      required: true,
    },
    wageRateSnapshot: {
      type: Number,
      required: true,
    },
    ratesUsed: {
      type: [rateUsedSchema],
      default: [],
    },
    calendarSettingsSnapshot: {
      weeklyOffDays: { type: [Number], default: [0] },
      holidays: { type: [String], default: [] },
      paidLeaveAllowance: { type: Number, default: 0 },
    },

    // Day counts
    totalDaysInMonth: { type: Number, required: true },
    workingDaysInMonth: { type: Number, required: true },
    eligibleWorkingDays: { type: Number, required: true },
    weeklyOffCount: { type: Number, default: 0 },
    holidayCount: { type: Number, default: 0 },
    notJoinedDays: { type: Number, default: 0 },
    presentDays: { type: Number, default: 0 },
    halfDays: { type: Number, default: 0 },
    absentDays: { type: Number, default: 0 },
    unmarkedDays: { type: Number, default: 0 },
    paidLeaveDays: { type: Number, default: 0 },
    payableDays: { type: Number, default: 0 },
    lateCount: { type: Number, default: 0 },
    totalHoursWorked: { type: Number, default: 0 },

    // Warnings (checked before approval)
    warnings: {
      unmarkedDates: { type: [String], default: [] },
      missingCheckOutDates: { type: [String], default: [] },
    },

    // Day-wise breakdown
    dailyBreakdown: {
      type: [dailyBreakdownSchema],
      default: [],
    },

    // Money figures (all rounded consistently to 2 decimals)
    grossPay: { type: Number, required: true, default: 0 },
    paidLeavePay: { type: Number, required: true, default: 0 },
    bonusTotal: { type: Number, required: true, default: 0 },
    deductionTotal: { type: Number, required: true, default: 0 },
    totalAdvanceEligible: { type: Number, required: true, default: 0 },
    totalAdvancePaid: { type: Number, required: true, default: 0 },
    advanceExcessCarryForward: { type: Number, required: true, default: 0 },
    advancePaymentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AdvancePayment',
      },
    ],
    advanceDeductionDetails: {
      type: [
        new mongoose.Schema(
          {
            advanceId: {
              type: mongoose.Schema.Types.ObjectId,
              ref: 'AdvancePayment',
              required: true,
            },
            requestDate: { type: Date, default: null },
            amountRequested: { type: Number, required: true },
            amountApproved: { type: Number, default: 0 },
            amountPaid: { type: Number, required: true },
            paymentDate: { type: Date, default: null },
            paymentMethod: { type: String, default: '' },
            transactionReference: { type: String, default: '' },
            carriedForwardFromMonth: { type: String, default: null },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    overtimeHours: { type: Number, default: 0 },
    overtimePay: { type: Number, default: 0 },
    netPay: { type: Number, required: true, default: 0 },
    finalPayableSalary: { type: Number, required: true, default: 0 },
    amountPaid: { type: Number, required: true, default: 0 },
    balanceDue: { type: Number, required: true, default: 0 },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'unpaid',
    },

    adjustments: {
      type: [adjustmentSchema],
      default: [],
    },

    status: {
      type: String,
      enum: PAYROLL_STATUSES,
      default: 'draft',
    },
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    lastCalculatedAt: { type: Date, default: Date.now },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Blocks duplicate payroll for the same worker and month inside a company.
payrollSchema.index({ companyId: 1, workerId: 1, month: 1 }, { unique: true });
payrollSchema.index({ companyId: 1, month: 1, status: 1 });
payrollSchema.index(
  { companyId: 1, advancePaymentIds: 1 },
  { sparse: true }
);

payrollSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const Payroll = mongoose.model('Payroll', payrollSchema);

export default Payroll;

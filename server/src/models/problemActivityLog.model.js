import mongoose from 'mongoose';

const problemActivityLogSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Company ID is required'],
      index: true,
    },
    problemReportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProblemReport',
      required: [true, 'Problem report ID is required'],
      index: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    fromStatus: {
      type: String,
      default: null,
    },
    toStatus: {
      type: String,
      default: null,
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
      trim: true,
      default: '',
      maxlength: [500, 'Reason cannot exceed 500 characters'],
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'problemActivityLogs',
  }
);

problemActivityLogSchema.index({ companyId: 1, problemReportId: 1, createdAt: -1 });

problemActivityLogSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const ProblemActivityLog = mongoose.model(
  'ProblemActivityLog',
  problemActivityLogSchema
);

export default ProblemActivityLog;

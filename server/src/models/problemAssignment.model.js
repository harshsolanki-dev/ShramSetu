import mongoose from 'mongoose';

const problemAssignmentSchema = new mongoose.Schema(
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
    assigneeType: {
      type: String,
      enum: ['site_manager', 'worker'],
      required: true,
    },
    assigneeUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assigneeWorkerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Worker',
      default: null,
      index: true,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Assignment notes cannot exceed 500 characters'],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'problemAssignments',
  }
);

problemAssignmentSchema.index({ companyId: 1, problemReportId: 1, createdAt: -1 });

problemAssignmentSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const ProblemAssignment = mongoose.model(
  'ProblemAssignment',
  problemAssignmentSchema
);

export default ProblemAssignment;

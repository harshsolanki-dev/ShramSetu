import mongoose from 'mongoose';

export const PROBLEM_CATEGORIES = [
  'wall_concrete',
  'water_leakage',
  'plumbing',
  'electrical',
  'material_damage',
  'safety',
  'other_unidentified',
];

export const PROBLEM_SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];

export const PROBLEM_STATUSES = [
  'submitted',
  'ai_processing',
  'ai_completed',
  'ai_failed',
  'under_review',
  'assigned',
  'in_progress',
  'resolved',
  'closed',
  'rejected',
];

export const problemImageRefSchema = new mongoose.Schema(
  {
    publicId: { type: String, required: true, trim: true },
    format: { type: String, default: 'jpg', trim: true },
    bytes: { type: Number, default: 0 },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    uploadedAt: { type: Date, default: Date.now },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { _id: false }
);

const aiAnalysisSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['not_started', 'processing', 'completed', 'failed'],
      default: 'not_started',
    },
    model: { type: String, default: '' },
    analyzedAt: { type: Date, default: null },
    errorMessage: { type: String, default: '' },
    disclaimer: {
      type: String,
      default:
        'AI suggestion only — not a certified engineering or safety diagnosis. Always verify with a qualified site supervisor or engineer.',
    },
    category: {
      type: String,
      enum: [...PROBLEM_CATEGORIES, ''],
      default: '',
    },
    severity: {
      type: String,
      enum: [...PROBLEM_SEVERITIES, ''],
      default: '',
    },
    visibleObservations: { type: [String], default: [] },
    possibleCauses: { type: [String], default: [] },
    inspectionSteps: { type: [String], default: [] },
    uncertainty: { type: String, default: '' },
    humanReviewRequired: { type: Boolean, default: true },
    isDangerous: { type: Boolean, default: false },
    workerSafetyNotice: { type: String, default: '' },
  },
  { _id: false }
);

const adminReviewSchema = new mongoose.Schema(
  {
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: { type: Date, default: null },
    correctedCategory: {
      type: String,
      enum: [...PROBLEM_CATEGORIES, ''],
      default: '',
    },
    correctedSeverity: {
      type: String,
      enum: [...PROBLEM_SEVERITIES, ''],
      default: '',
    },
    reviewNotes: { type: String, trim: true, default: '', maxlength: 1000 },
    rejectionReason: { type: String, trim: true, default: '', maxlength: 500 },
  },
  { _id: false }
);

const resolutionSchema = new mongoose.Schema(
  {
    notes: { type: String, trim: true, default: '', maxlength: 2000 },
    afterPhotos: { type: [problemImageRefSchema], default: [] },
    resolvedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: { type: Date, default: null },
    verifiedByAdminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
  },
  { _id: false }
);

const problemReportSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Company ID is required'],
      index: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project ID is required'],
      index: true,
    },
    siteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Site',
      required: [true, 'Site ID is required'],
      index: true,
    },
    reportedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporter user ID is required'],
      index: true,
    },
    reportedByWorkerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Worker',
      default: null,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Problem title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [160, 'Title cannot exceed 160 characters'],
    },
    description: {
      type: String,
      required: [true, 'Problem description is required'],
      trim: true,
      minlength: [5, 'Description must be at least 5 characters'],
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    category: {
      type: String,
      enum: {
        values: PROBLEM_CATEGORIES,
        message: 'Invalid problem category',
      },
      required: true,
      default: 'other_unidentified',
    },
    // Private Cloudinary references only (signed expiring URLs generated on read)
    photos: {
      type: [problemImageRefSchema],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 5,
        message: 'At most 5 photos can be attached to a problem report',
      },
    },
    status: {
      type: String,
      enum: {
        values: PROBLEM_STATUSES,
        message: 'Invalid problem report status',
      },
      default: 'submitted',
      index: true,
    },
    aiAnalysis: {
      type: aiAnalysisSchema,
      default: () => ({}),
    },
    adminReview: {
      type: adminReviewSchema,
      default: () => ({}),
    },
    currentAssigneeType: {
      type: String,
      enum: ['site_manager', 'worker', null],
      default: null,
    },
    currentAssigneeUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    currentAssigneeWorkerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Worker',
      default: null,
      index: true,
    },
    resolution: {
      type: resolutionSchema,
      default: () => ({}),
    },
    linkedTaskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'problemReports',
  }
);

problemReportSchema.index({ companyId: 1, status: 1, createdAt: -1 });
problemReportSchema.index({ companyId: 1, siteId: 1, status: 1, createdAt: -1 });
problemReportSchema.index({ companyId: 1, reportedByUserId: 1, createdAt: -1 });
problemReportSchema.index({ companyId: 1, currentAssigneeUserId: 1, status: 1 });

problemReportSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const ProblemReport = mongoose.model('ProblemReport', problemReportSchema);

export default ProblemReport;

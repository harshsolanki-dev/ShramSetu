import mongoose from 'mongoose';

export const INCIDENT_SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];
export const INCIDENT_STATUSES = ['Open', 'Closed'];

const safetyIncidentSchema = new mongoose.Schema(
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
    incidentDate: {
      type: Date,
      required: [true, 'Incident date is required'],
    },
    description: {
      type: String,
      required: [true, 'Incident description is required'],
      trim: true,
      minlength: [3, 'Description must be at least 3 characters'],
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    severity: {
      type: String,
      enum: {
        values: INCIDENT_SEVERITIES,
        message: 'Severity must be Low, Medium, High, or Critical',
      },
      default: 'Medium',
    },
    correctiveAction: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'Corrective action cannot exceed 1000 characters'],
    },
    assignedPerson: {
      type: String,
      trim: true,
      default: '',
      maxlength: [120, 'Assigned person cannot exceed 120 characters'],
    },
    status: {
      type: String,
      enum: {
        values: INCIDENT_STATUSES,
        message: 'Status must be Open or Closed',
      },
      default: 'Open',
    },
    closedAt: {
      type: Date,
      default: null,
    },
    closedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

safetyIncidentSchema.index({ companyId: 1, siteId: 1, incidentDate: -1 });
safetyIncidentSchema.index({ companyId: 1, status: 1, severity: 1 });

safetyIncidentSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const SafetyIncident = mongoose.model('SafetyIncident', safetyIncidentSchema);

export default SafetyIncident;

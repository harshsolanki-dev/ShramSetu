import mongoose from 'mongoose';

export const ATTENDANCE_STATUSES = ['present', 'half_day', 'absent', 'leave'];
export const ATTENDANCE_METHODS = ['qr_gps', 'manual'];

const punchSchema = new mongoose.Schema(
  {
    time: { type: Date, required: true },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        default: undefined,
      },
    },
    accuracyMeters: { type: Number, default: null },
    distanceMeters: { type: Number, default: null },
    qrVerified: { type: Boolean, default: false },
    gpsVerified: { type: Boolean, default: false },
    method: {
      type: String,
      enum: ATTENDANCE_METHODS,
      required: true,
    },
  },
  { _id: false }
);

const attendanceSchema = new mongoose.Schema(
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
    },
    siteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Site',
      required: [true, 'Site ID is required'],
      index: true,
    },
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Worker',
      required: [true, 'Worker ID is required'],
      index: true,
    },
    // Normalized 'YYYY-MM-DD' in Asia/Kolkata
    date: {
      type: String,
      required: [true, 'Attendance date is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'],
    },
    checkIn: {
      type: punchSchema,
      default: null,
    },
    checkOut: {
      type: punchSchema,
      default: null,
    },
    hoursWorked: {
      type: Number,
      default: 0,
      min: 0,
    },
    overtimeHours: {
      type: Number,
      default: 0,
      min: 0,
    },
    isLate: {
      type: Boolean,
      default: false,
    },
    lateMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: {
        values: ATTENDANCE_STATUSES,
        message: 'Status must be present, half_day, or absent',
      },
      required: true,
      default: 'present',
    },
    source: {
      type: String,
      enum: ATTENDANCE_METHODS,
      default: 'qr_gps',
    },
    manualReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Enforces strictly one attendance record per worker per day inside a company.
attendanceSchema.index({ companyId: 1, workerId: 1, date: 1 }, { unique: true });
attendanceSchema.index({ companyId: 1, siteId: 1, date: 1 });
attendanceSchema.index({ companyId: 1, date: -1 });

attendanceSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const Attendance = mongoose.model('Attendance', attendanceSchema);

export default Attendance;

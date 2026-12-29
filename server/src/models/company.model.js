import mongoose from 'mongoose';

const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      minlength: [2, 'Company name must be at least 2 characters'],
      maxlength: [120, 'Company name cannot exceed 120 characters'],
    },
    code: {
      type: String,
      required: [true, 'Company code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      match: [
        /^[A-Z0-9][A-Z0-9_-]{2,29}$/,
        'Company code must be 3-30 characters (letters, numbers, - or _)',
      ],
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: '',
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    gstNumber: {
      type: String,
      uppercase: true,
      trim: true,
      default: '',
    },
    logoUrl: {
      type: String,
      trim: true,
      default: '',
    },
    settings: {
      defaultShiftHours: { type: Number, default: 8, min: 1, max: 24 },
      shiftStartTime: { type: String, default: '09:00', trim: true },
      lateGraceMinutes: { type: Number, default: 15, min: 0, max: 180 },
      halfDayHours: { type: Number, default: 4, min: 0.5, max: 12 },
      defaultGeofenceMeters: { type: Number, default: 100, min: 10, max: 5000 },
      weeklyOffDays: { type: [Number], default: [0] }, // 0=Sun ... 6=Sat
      holidays: { type: [String], default: [] }, // ['YYYY-MM-DD']
      paidLeaveDays: { type: Number, default: 0, min: 0, max: 31 },
      currency: { type: String, default: 'INR', uppercase: true, trim: true },
      timezone: { type: String, default: 'Asia/Kolkata', trim: true },
    },
    status: {
      type: String,
      enum: ['active', 'suspended'],
      default: 'active',
    },
  },
  {
    timestamps: true,
  }
);

companySchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const Company = mongoose.model('Company', companySchema);

export default Company;

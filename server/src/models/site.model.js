import mongoose from 'mongoose';

const siteSchema = new mongoose.Schema(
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
    name: {
      type: String,
      required: [true, 'Site name is required'],
      trim: true,
      minlength: [2, 'Site name must be at least 2 characters'],
      maxlength: [120, 'Site name cannot exceed 120 characters'],
    },
    code: {
      type: String,
      required: [true, 'Site code is required'],
      uppercase: true,
      trim: true,
      maxlength: [30, 'Site code cannot exceed 30 characters'],
    },
    address: {
      type: String,
      required: [true, 'Site address is required'],
      trim: true,
      minlength: [3, 'Site address must be at least 3 characters'],
      maxlength: [300, 'Site address cannot exceed 300 characters'],
    },
    // GeoJSON Point: coordinates order is [longitude, latitude]
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
        required: true,
      },
      coordinates: {
        type: [Number],
        required: [true, 'Site coordinates are required'],
        validate: {
          validator(coords) {
            return (
              Array.isArray(coords) &&
              coords.length === 2 &&
              Number.isFinite(coords[0]) &&
              Number.isFinite(coords[1]) &&
              coords[0] >= -180 &&
              coords[0] <= 180 &&
              coords[1] >= -90 &&
              coords[1] <= 90
            );
          },
          message:
            'Coordinates must be valid [longitude (-180..180), latitude (-90..90)]',
        },
      },
    },
    attendanceRadiusMeters: {
      type: Number,
      required: [true, 'Attendance radius is required'],
      default: 100,
      min: [1, 'Attendance radius must be positive'],
      max: [5000, 'Attendance radius cannot exceed 5000 metres'],
    },
    assignedManagerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Assigned Site Manager is required'],
      index: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    archivedBy: {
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

siteSchema.index({ companyId: 1, code: 1 }, { unique: true });
siteSchema.index({ companyId: 1, projectId: 1, isArchived: 1 });
siteSchema.index({ companyId: 1, assignedManagerId: 1, isArchived: 1 });
siteSchema.index({ location: '2dsphere' });

siteSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    if (ret.location?.coordinates?.length === 2) {
      ret.longitude = ret.location.coordinates[0];
      ret.latitude = ret.location.coordinates[1];
    }
    delete ret.__v;
    return ret;
  },
});

const Site = mongoose.model('Site', siteSchema);

export default Site;

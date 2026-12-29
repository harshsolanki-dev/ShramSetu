import mongoose from 'mongoose';

const materialSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Company ID is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Material name is required'],
      trim: true,
      minlength: [2, 'Material name must be at least 2 characters'],
      maxlength: [120, 'Material name cannot exceed 120 characters'],
    },
    nameLower: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    category: {
      type: String,
      trim: true,
      default: 'General',
      maxlength: [60, 'Category cannot exceed 60 characters'],
    },
    unit: {
      type: String,
      required: [true, 'Unit is required'],
      trim: true,
      minlength: [1, 'Unit is required'],
      maxlength: [30, 'Unit cannot exceed 30 characters'],
    },
    minStockLevel: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Minimum stock level cannot be negative'],
    },
    isActive: {
      type: Boolean,
      default: true,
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

materialSchema.index({ companyId: 1, nameLower: 1 }, { unique: true });

materialSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    delete ret.nameLower;
    return ret;
  },
});

const Material = mongoose.model('Material', materialSchema);

export default Material;

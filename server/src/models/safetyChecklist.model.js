import mongoose from 'mongoose';

export const CHECKLIST_ITEM_STATUSES = ['compliant', 'non_compliant', 'na'];

const checklistItemSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: CHECKLIST_ITEM_STATUSES,
      required: true,
      default: 'compliant',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Notes cannot exceed 300 characters'],
    },
  },
  { _id: false }
);

const safetyChecklistSchema = new mongoose.Schema(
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
    date: {
      type: String,
      required: [true, 'Inspection date is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'],
    },
    items: {
      helmet: { type: checklistItemSchema, required: true },
      safetyShoes: { type: checklistItemSchema, required: true },
      gloves: { type: checklistItemSchema, required: true },
      harness: { type: checklistItemSchema, required: true },
      clearWorkArea: { type: checklistItemSchema, required: true },
    },
    overallNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Overall notes cannot exceed 500 characters'],
    },
    inspectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

safetyChecklistSchema.index(
  { companyId: 1, siteId: 1, date: 1 },
  { unique: true }
);

safetyChecklistSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const SafetyChecklist = mongoose.model('SafetyChecklist', safetyChecklistSchema);

export default SafetyChecklist;

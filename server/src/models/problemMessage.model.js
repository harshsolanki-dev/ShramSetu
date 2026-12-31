import mongoose from 'mongoose';
import { problemImageRefSchema } from './problemReport.model.js';

const readReceiptSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    readAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const problemMessageSchema = new mongoose.Schema(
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
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Sender ID is required'],
    },
    senderRole: {
      type: String,
      required: true,
    },
    text: {
      type: String,
      trim: true,
      default: '',
      maxlength: [2000, 'Message cannot exceed 2000 characters'],
    },
    attachments: {
      type: [problemImageRefSchema],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 5,
        message: 'At most 5 images can be attached to a message',
      },
    },
    readBy: {
      type: [readReceiptSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'problemMessages',
  }
);

problemMessageSchema.index({ companyId: 1, problemReportId: 1, createdAt: 1 });

problemMessageSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const ProblemMessage = mongoose.model('ProblemMessage', problemMessageSchema);

export default ProblemMessage;

import mongoose from 'mongoose';

export const INVENTORY_TX_TYPES = [
  'opening',
  'purchase',
  'usage',
  'transfer',
  'adjustment',
];

export const INVENTORY_TX_DIRECTIONS = ['in', 'out'];
export const INVENTORY_TX_STATUSES = ['completed', 'reversed'];

const inventoryTransactionSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Company ID is required'],
      index: true,
    },
    materialId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Material',
      required: [true, 'Material is required'],
      index: true,
    },
    // For transfer: siteId is the source site; toSiteId is the destination site.
    siteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Site',
      required: [true, 'Site is required'],
      index: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project is required'],
      index: true,
    },
    toSiteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Site',
      default: null,
      index: true,
    },
    toProjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
    type: {
      type: String,
      required: true,
      enum: {
        values: INVENTORY_TX_TYPES,
        message:
          'Transaction type must be opening, purchase, usage, transfer, or adjustment',
      },
      index: true,
    },
    // Used mainly for adjustment ('in' = +qty, 'out' = -qty)
    direction: {
      type: String,
      enum: INVENTORY_TX_DIRECTIONS,
      required: true,
      default: 'in',
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [0.001, 'Quantity must be greater than 0'],
    },
    // Admin-only pricing fields (stripped for Site Managers)
    unitPrice: {
      type: Number,
      default: null,
      min: [0, 'Unit price cannot be negative'],
    },
    totalPrice: {
      type: Number,
      default: null,
      min: [0, 'Total price cannot be negative'],
    },
    supplierName: {
      type: String,
      trim: true,
      default: '',
      maxlength: [120, 'Supplier name cannot exceed 120 characters'],
    },
    referenceNumber: {
      type: String,
      trim: true,
      default: '',
      maxlength: [80, 'Reference number cannot exceed 80 characters'],
    },
    reason: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Reason cannot exceed 300 characters'],
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Notes cannot exceed 300 characters'],
    },
    transactionDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    status: {
      type: String,
      enum: INVENTORY_TX_STATUSES,
      default: 'completed',
      index: true,
    },
    reversedAt: {
      type: Date,
      default: null,
    },
    reversedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reversalReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Reversal reason cannot exceed 300 characters'],
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

inventoryTransactionSchema.index({
  companyId: 1,
  siteId: 1,
  materialId: 1,
  transactionDate: -1,
});
inventoryTransactionSchema.index({
  companyId: 1,
  toSiteId: 1,
  materialId: 1,
  transactionDate: -1,
});

inventoryTransactionSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const InventoryTransaction = mongoose.model(
  'InventoryTransaction',
  inventoryTransactionSchema
);

export default InventoryTransaction;

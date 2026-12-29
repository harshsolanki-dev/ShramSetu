import mongoose from 'mongoose';

/**
 * Per-site stock ledger for atomic concurrency-safe updates.
 * Invariant:
 *   quantity = openingQty + purchasedQty + transferredInQty - usedQty - transferredOutQty + adjustmentNetQty
 *   quantity >= 0 (enforced atomically via conditional findOneAndUpdate)
 */
const siteStockSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    siteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Site',
      required: true,
      index: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    materialId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Material',
      required: true,
      index: true,
    },
    quantity: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Stock quantity cannot be negative'],
    },
    openingQty: { type: Number, required: true, default: 0 },
    purchasedQty: { type: Number, required: true, default: 0 },
    transferredInQty: { type: Number, required: true, default: 0 },
    usedQty: { type: Number, required: true, default: 0 },
    transferredOutQty: { type: Number, required: true, default: 0 },
    adjustmentNetQty: { type: Number, required: true, default: 0 },
  },
  {
    timestamps: true,
  }
);

siteStockSchema.index(
  { companyId: 1, siteId: 1, materialId: 1 },
  { unique: true }
);

siteStockSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret.__v;
    return ret;
  },
});

const SiteStock = mongoose.model('SiteStock', siteStockSchema);

export default SiteStock;

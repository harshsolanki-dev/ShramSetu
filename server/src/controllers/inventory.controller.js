import mongoose from 'mongoose';
import AuditLog from '../models/auditLog.model.js';
import InventoryTransaction, {
  INVENTORY_TX_STATUSES,
  INVENTORY_TX_TYPES,
} from '../models/inventoryTransaction.model.js';
import Material from '../models/material.model.js';
import Site from '../models/site.model.js';
import SiteStock from '../models/siteStock.model.js';
import { notifyLowStockAlert } from '../services/notification.service.js';
import { AppError } from '../utils/errors.js';
import { roundMoney } from '../utils/payroll.js';

function assertValidObjectId(id, label = 'ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

function roundQty(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 1000) / 1000;
}

async function getManagerAssignedSiteIds(companyId, userId) {
  const sites = await Site.find({
    companyId,
    assignedManagerId: userId,
    isArchived: false,
  }).select('_id');
  return sites.map((s) => s._id);
}

const txPopulate = [
  { path: 'materialId', select: 'name unit category minStockLevel' },
  { path: 'siteId', select: 'name code' },
  { path: 'projectId', select: 'name code' },
  { path: 'toSiteId', select: 'name code' },
  { path: 'toProjectId', select: 'name code' },
  { path: 'recordedBy', select: 'name role' },
  { path: 'reversedBy', select: 'name role' },
];

function serializeTransaction(tx, { hidePrices = false } = {}) {
  const mat =
    tx.materialId && typeof tx.materialId === 'object' && tx.materialId._id
      ? tx.materialId
      : null;
  const site =
    tx.siteId && typeof tx.siteId === 'object' && tx.siteId._id
      ? tx.siteId
      : null;
  const project =
    tx.projectId && typeof tx.projectId === 'object' && tx.projectId._id
      ? tx.projectId
      : null;
  const toSite =
    tx.toSiteId && typeof tx.toSiteId === 'object' && tx.toSiteId._id
      ? tx.toSiteId
      : null;

  const base = {
    id: tx._id,
    companyId: tx.companyId,
    materialId: mat ? mat._id : tx.materialId,
    material: mat
      ? { id: mat._id, name: mat.name, unit: mat.unit, category: mat.category }
      : null,
    siteId: site ? site._id : tx.siteId,
    site: site ? { id: site._id, name: site.name, code: site.code } : null,
    projectId: project ? project._id : tx.projectId,
    project: project ? { id: project._id, name: project.name, code: project.code } : null,
    toSiteId: toSite ? toSite._id : tx.toSiteId || null,
    toSite: toSite ? { id: toSite._id, name: toSite.name, code: toSite.code } : null,
    type: tx.type,
    direction: tx.direction,
    quantity: roundQty(tx.quantity),
    supplierName: tx.supplierName || '',
    referenceNumber: tx.referenceNumber || '',
    reason: tx.reason || '',
    notes: tx.notes || '',
    transactionDate: tx.transactionDate,
    status: tx.status,
    reversedAt: tx.reversedAt,
    reversedBy:
      tx.reversedBy && typeof tx.reversedBy === 'object' && tx.reversedBy._id
        ? { id: tx.reversedBy._id, name: tx.reversedBy.name }
        : null,
    reversalReason: tx.reversalReason || '',
    recordedBy:
      tx.recordedBy && typeof tx.recordedBy === 'object' && tx.recordedBy._id
        ? { id: tx.recordedBy._id, name: tx.recordedBy.name, role: tx.recordedBy.role }
        : null,
    createdAt: tx.createdAt,
  };

  if (!hidePrices) {
    base.unitPrice = tx.unitPrice !== null && tx.unitPrice !== undefined ? roundMoney(tx.unitPrice) : null;
    base.totalPrice = tx.totalPrice !== null && tx.totalPrice !== undefined ? roundMoney(tx.totalPrice) : null;
  }

  return base;
}

// --- MATERIALS CRUD ---

export async function listMaterials(req, res) {
  const filter = { companyId: req.companyId };
  if (req.query.active === 'true') filter.isActive = true;
  if (req.query.search && String(req.query.search).trim()) {
    const q = String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: q, $options: 'i' } },
      { category: { $regex: q, $options: 'i' } },
      { unit: { $regex: q, $options: 'i' } },
    ];
  }

  const materials = await Material.find(filter).sort({ name: 1 });
  return res.json({
    count: materials.length,
    materials: materials.map((m) => m.toJSON()),
  });
}

export async function createMaterial(req, res) {
  const { name, category, unit, minStockLevel } = req.validatedBody;
  const nameLower = name.trim().toLowerCase();

  const existing = await Material.findOne({
    companyId: req.companyId,
    nameLower,
  });
  if (existing) {
    throw new AppError(409, `Material "${name}" already exists in your company.`);
  }

  const material = await Material.create({
    companyId: req.companyId,
    name: name.trim(),
    nameLower,
    category: category || 'General',
    unit: unit.trim(),
    minStockLevel: roundQty(minStockLevel),
    createdBy: req.user._id,
  });

  return res.status(201).json({
    message: `Material "${material.name}" created.`,
    material: material.toJSON(),
  });
}

export async function updateMaterial(req, res) {
  const { id } = req.params;
  assertValidObjectId(id, 'material ID');

  const material = await Material.findOne({ _id: id, companyId: req.companyId });
  if (!material) throw new AppError(404, 'Material not found.');

  const updates = req.validatedBody;
  if (updates.name !== undefined) {
    const nextLower = updates.name.trim().toLowerCase();
    const dup = await Material.findOne({
      companyId: req.companyId,
      nameLower: nextLower,
      _id: { $ne: material._id },
    });
    if (dup) {
      throw new AppError(409, `Another material named "${updates.name}" already exists.`);
    }
    material.name = updates.name.trim();
    material.nameLower = nextLower;
  }
  if (updates.category !== undefined) material.category = updates.category;
  if (updates.unit !== undefined) material.unit = updates.unit.trim();
  if (updates.minStockLevel !== undefined) {
    material.minStockLevel = roundQty(updates.minStockLevel);
  }
  if (updates.isActive !== undefined) material.isActive = updates.isActive;

  await material.save();
  return res.json({
    message: `Material "${material.name}" updated.`,
    material: material.toJSON(),
  });
}

// --- STOCK BY SITE ---

export async function getSiteStock(req, res) {
  const filter = { companyId: req.companyId };

  if (req.user.role === 'site_manager') {
    const allowedSiteIds = await getManagerAssignedSiteIds(
      req.companyId,
      req.user._id
    );
    if (allowedSiteIds.length === 0) {
      return res.json({
        count: 0,
        lowStockCount: 0,
        stocks: [],
      });
    }
    if (req.query.siteId) {
      const reqSiteId = String(req.query.siteId);
      assertValidObjectId(reqSiteId, 'site ID');
      if (!allowedSiteIds.some((id) => String(id) === reqSiteId)) {
        throw new AppError(403, 'Access denied. You are not assigned to this site.');
      }
      filter.siteId = reqSiteId;
    } else {
      filter.siteId = { $in: allowedSiteIds };
    }
  } else if (req.query.siteId) {
    assertValidObjectId(String(req.query.siteId), 'site ID');
    filter.siteId = String(req.query.siteId);
  }

  if (req.query.materialId) {
    assertValidObjectId(String(req.query.materialId), 'material ID');
    filter.materialId = String(req.query.materialId);
  }

  const rows = await SiteStock.find(filter)
    .populate('materialId', 'name unit category minStockLevel isActive')
    .populate('siteId', 'name code')
    .populate('projectId', 'name code')
    .sort({ updatedAt: -1 });

  let stocks = rows
    .filter((r) => r.materialId && r.siteId)
    .map((r) => {
      const qty = roundQty(r.quantity);
      const minLevel = roundQty(r.materialId.minStockLevel || 0);
      const isLowStock = qty <= minLevel;
      return {
        id: r._id,
        siteId: r.siteId._id,
        site: { id: r.siteId._id, name: r.siteId.name, code: r.siteId.code },
        projectId: r.projectId?._id || r.projectId,
        project: r.projectId
          ? { id: r.projectId._id, name: r.projectId.name, code: r.projectId.code }
          : null,
        materialId: r.materialId._id,
        material: {
          id: r.materialId._id,
          name: r.materialId.name,
          unit: r.materialId.unit,
          category: r.materialId.category,
          minStockLevel: minLevel,
        },
        quantity: qty,
        openingQty: roundQty(r.openingQty),
        purchasedQty: roundQty(r.purchasedQty),
        transferredInQty: roundQty(r.transferredInQty),
        usedQty: roundQty(r.usedQty),
        transferredOutQty: roundQty(r.transferredOutQty),
        adjustmentNetQty: roundQty(r.adjustmentNetQty),
        minStockLevel: minLevel,
        isLowStock,
        updatedAt: r.updatedAt,
      };
    });

  if (req.query.search && String(req.query.search).trim()) {
    const q = String(req.query.search).trim().toLowerCase();
    stocks = stocks.filter(
      (s) =>
        s.material.name.toLowerCase().includes(q) ||
        s.site.name.toLowerCase().includes(q) ||
        (s.material.category || '').toLowerCase().includes(q)
    );
  }

  const lowStockCount = stocks.filter((s) => s.isLowStock).length;

  if (String(req.query.lowStockOnly) === 'true') {
    stocks = stocks.filter((s) => s.isLowStock);
  }

  return res.json({
    count: stocks.length,
    lowStockCount,
    stocks,
  });
}

// --- ATOMIC STOCK HELPERS ---

async function addStock({ companyId, siteId, projectId, materialId, qty, fieldInc, session }) {
  return SiteStock.findOneAndUpdate(
    { companyId, siteId, materialId },
    {
      $setOnInsert: { companyId, siteId, projectId, materialId },
      $inc: { quantity: qty, ...fieldInc },
    },
    { upsert: true, returnDocument: 'after', session }
  );
}

async function deductStock({ companyId, siteId, materialId, qty, fieldInc, session, siteName = 'this site' }) {
  const updated = await SiteStock.findOneAndUpdate(
    {
      companyId,
      siteId,
      materialId,
      quantity: { $gte: qty },
    },
    {
      $inc: { quantity: -qty, ...fieldInc },
    },
    { returnDocument: 'after', session }
  );

  if (!updated) {
    const current = await SiteStock.findOne({ companyId, siteId, materialId })
      .select('quantity')
      .session(session);
    const available = roundQty(current?.quantity || 0);
    throw new AppError(
      400,
      `Insufficient stock at ${siteName}. Available: ${available}, requested: ${qty}. Negative stock is not allowed.`
    );
  }

  return updated;
}

// --- RECORD TRANSACTION (Concurrency-safe & Atomic) ---

export async function recordInventoryTransaction(req, res) {
  const {
    materialId,
    siteId,
    toSiteId,
    type,
    direction: rawDirection,
    quantity: rawQty,
    unitPrice,
    supplierName,
    referenceNumber,
    reason,
    notes,
    transactionDate,
  } = req.validatedBody;

  const isManager = req.user.role === 'site_manager';
  if (isManager && type !== 'usage') {
    throw new AppError(
      403,
      'Site Managers can only record material usage. Contact your Company Admin for opening stock, purchases, transfers, or adjustments.'
    );
  }

  assertValidObjectId(materialId, 'material ID');
  assertValidObjectId(siteId, 'site ID');
  if (toSiteId) assertValidObjectId(toSiteId, 'destination site ID');

  const [material, site, toSite] = await Promise.all([
    Material.findOne({ _id: materialId, companyId: req.companyId, isActive: true }),
    Site.findOne({ _id: siteId, companyId: req.companyId, isArchived: false }),
    toSiteId
      ? Site.findOne({ _id: toSiteId, companyId: req.companyId, isArchived: false })
      : null,
  ]);

  if (!material) throw new AppError(404, 'Active material not found in your company.');
  if (!site) throw new AppError(404, 'Site not found in your company or is archived.');
  if (type === 'transfer' && !toSite) {
    throw new AppError(404, 'Destination site not found in your company or is archived.');
  }

  if (isManager && String(site.assignedManagerId) !== String(req.user._id)) {
    throw new AppError(
      403,
      'Access denied. Site Managers can only record usage for their assigned sites.'
    );
  }

  const qty = roundQty(rawQty);
  let resolvedDirection = 'in';
  if (type === 'usage' || type === 'transfer') resolvedDirection = 'out';
  else if (type === 'adjustment') resolvedDirection = rawDirection;

  // Pricing only allowed on Admin purchases
  const resolvedUnitPrice =
    !isManager && type === 'purchase' && unitPrice !== null && unitPrice !== undefined
      ? roundMoney(unitPrice)
      : null;
  const resolvedTotalPrice =
    resolvedUnitPrice !== null ? roundMoney(qty * resolvedUnitPrice) : null;

  const session = await mongoose.startSession();
  let createdTx = null;
  let sourceStock = null;
  let destStock = null;

  try {
    await session.withTransaction(async () => {
      if (type === 'opening') {
        sourceStock = await addStock({
          companyId: req.companyId,
          siteId: site._id,
          projectId: site.projectId,
          materialId: material._id,
          qty,
          fieldInc: { openingQty: qty },
          session,
        });
      } else if (type === 'purchase') {
        sourceStock = await addStock({
          companyId: req.companyId,
          siteId: site._id,
          projectId: site.projectId,
          materialId: material._id,
          qty,
          fieldInc: { purchasedQty: qty },
          session,
        });
      } else if (type === 'usage') {
        sourceStock = await deductStock({
          companyId: req.companyId,
          siteId: site._id,
          materialId: material._id,
          qty,
          fieldInc: { usedQty: qty },
          session,
          siteName: site.name,
        });
      } else if (type === 'transfer') {
        sourceStock = await deductStock({
          companyId: req.companyId,
          siteId: site._id,
          materialId: material._id,
          qty,
          fieldInc: { transferredOutQty: qty },
          session,
          siteName: site.name,
        });
        destStock = await addStock({
          companyId: req.companyId,
          siteId: toSite._id,
          projectId: toSite.projectId,
          materialId: material._id,
          qty,
          fieldInc: { transferredInQty: qty },
          session,
        });
      } else if (type === 'adjustment') {
        if (resolvedDirection === 'in') {
          sourceStock = await addStock({
            companyId: req.companyId,
            siteId: site._id,
            projectId: site.projectId,
            materialId: material._id,
            qty,
            fieldInc: { adjustmentNetQty: qty },
            session,
          });
        } else {
          sourceStock = await deductStock({
            companyId: req.companyId,
            siteId: site._id,
            materialId: material._id,
            qty,
            fieldInc: { adjustmentNetQty: -qty },
            session,
            siteName: site.name,
          });
        }
      }

      const [txDoc] = await InventoryTransaction.create(
        [
          {
            companyId: req.companyId,
            materialId: material._id,
            siteId: site._id,
            projectId: site.projectId,
            toSiteId: toSite ? toSite._id : null,
            toProjectId: toSite ? toSite.projectId : null,
            type,
            direction: resolvedDirection,
            quantity: qty,
            unitPrice: resolvedUnitPrice,
            totalPrice: resolvedTotalPrice,
            supplierName: !isManager && type === 'purchase' ? supplierName : '',
            referenceNumber: referenceNumber || '',
            reason: reason || '',
            notes: notes || '',
            transactionDate: transactionDate ? new Date(transactionDate) : new Date(),
            status: 'completed',
            recordedBy: req.user._id,
          },
        ],
        { session }
      );
      createdTx = txDoc;

      await AuditLog.create(
        [
          {
            companyId: req.companyId,
            entityType: 'inventory_transaction',
            entityId: createdTx._id,
            action: 'inventory_transaction_record',
            performedBy: req.user._id,
            performedByRole: req.user.role,
            reason:
              reason ||
              `Recorded ${type} of ${qty} ${material.unit} ${material.name} at ${site.name}`,
            oldValue: null,
            newValue: {
              type,
              direction: resolvedDirection,
              quantity: qty,
              siteStockAfter: roundQty(sourceStock?.quantity || 0),
              ...(destStock ? { destSiteStockAfter: roundQty(destStock.quantity) } : {}),
            },
          },
        ],
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  await createdTx.populate(txPopulate);

  // Low-stock alert (deduplicated per site+material+day, never breaks main action)
  const finalSourceQty = roundQty(sourceStock?.quantity || 0);
  if (finalSourceQty <= roundQty(material.minStockLevel || 0)) {
    await notifyLowStockAlert({
      companyId: req.companyId,
      siteId: site._id,
      siteName: site.name,
      materialId: material._id,
      materialName: material.name,
      unit: material.unit,
      quantity: finalSourceQty,
      minStockLevel: roundQty(material.minStockLevel || 0),
    });
  }

  return res.status(201).json({
    message:
      type === 'transfer'
        ? `Transferred ${qty} ${material.unit} of ${material.name} from ${site.name} to ${toSite.name}.`
        : `Recorded ${type} of ${qty} ${material.unit} of ${material.name} at ${site.name}.`,
    transaction: serializeTransaction(createdTx, { hidePrices: isManager }),
    stockAfter: roundQty(sourceStock?.quantity || 0),
    ...(destStock ? { destStockAfter: roundQty(destStock.quantity) } : {}),
  });
}

// --- LIST TRANSACTIONS ---

export async function listInventoryTransactions(req, res) {
  const isManager = req.user.role === 'site_manager';
  const filter = { companyId: req.companyId };

  if (isManager) {
    const allowedSiteIds = await getManagerAssignedSiteIds(
      req.companyId,
      req.user._id
    );
    if (allowedSiteIds.length === 0) {
      return res.json({ count: 0, transactions: [] });
    }
    if (req.query.siteId) {
      const reqSiteId = String(req.query.siteId);
      assertValidObjectId(reqSiteId, 'site ID');
      if (!allowedSiteIds.some((id) => String(id) === reqSiteId)) {
        throw new AppError(403, 'Access denied. You are not assigned to this site.');
      }
      filter.$or = [{ siteId: reqSiteId }, { toSiteId: reqSiteId }];
    } else {
      filter.$or = [
        { siteId: { $in: allowedSiteIds } },
        { toSiteId: { $in: allowedSiteIds } },
      ];
    }
  } else if (req.query.siteId) {
    const reqSiteId = String(req.query.siteId);
    assertValidObjectId(reqSiteId, 'site ID');
    filter.$or = [{ siteId: reqSiteId }, { toSiteId: reqSiteId }];
  }

  if (req.query.materialId) {
    assertValidObjectId(String(req.query.materialId), 'material ID');
    filter.materialId = String(req.query.materialId);
  }
  if (req.query.type) {
    const t = String(req.query.type);
    if (!INVENTORY_TX_TYPES.includes(t)) {
      throw new AppError(400, `Invalid type. Must be one of: ${INVENTORY_TX_TYPES.join(', ')}.`);
    }
    filter.type = t;
  }
  if (req.query.status) {
    const st = String(req.query.status);
    if (!INVENTORY_TX_STATUSES.includes(st)) {
      throw new AppError(400, 'Status must be completed or reversed.');
    }
    filter.status = st;
  }

  const txs = await InventoryTransaction.find(filter)
    .populate(txPopulate)
    .sort({ transactionDate: -1, createdAt: -1 })
    .limit(200);

  return res.json({
    count: txs.length,
    transactions: txs.map((tx) =>
      serializeTransaction(tx, { hidePrices: isManager })
    ),
  });
}

// --- ADMIN ONLY: REVERSE TRANSACTION (NEVER DELETE) ---

export async function reverseInventoryTransaction(req, res) {
  const { id } = req.params;
  const { reason } = req.validatedBody;
  assertValidObjectId(id, 'transaction ID');

  const session = await mongoose.startSession();
  let reversedTx = null;
  let sourceStock = null;
  let destStock = null;

  try {
    await session.withTransaction(async () => {
      const tx = await InventoryTransaction.findOneAndUpdate(
        {
          _id: id,
          companyId: req.companyId,
          status: 'completed',
        },
        {
          $set: {
            status: 'reversed',
            reversedAt: new Date(),
            reversedBy: req.user._id,
            reversalReason: reason,
          },
        },
        { returnDocument: 'after', session }
      );

      if (!tx) {
        const existing = await InventoryTransaction.findOne({
          _id: id,
          companyId: req.companyId,
        })
          .select('status')
          .session(session);
        if (!existing) throw new AppError(404, 'Inventory transaction not found.');
        throw new AppError(409, 'This inventory transaction has already been reversed.');
      }

      const qty = roundQty(tx.quantity);

      if (tx.type === 'opening') {
        sourceStock = await deductStock({
          companyId: req.companyId,
          siteId: tx.siteId,
          materialId: tx.materialId,
          qty,
          fieldInc: { openingQty: -qty },
          session,
          siteName: 'the site (cannot reverse opening stock that was already consumed)',
        });
      } else if (tx.type === 'purchase') {
        sourceStock = await deductStock({
          companyId: req.companyId,
          siteId: tx.siteId,
          materialId: tx.materialId,
          qty,
          fieldInc: { purchasedQty: -qty },
          session,
          siteName: 'the site (cannot reverse purchase that was already consumed)',
        });
      } else if (tx.type === 'usage') {
        sourceStock = await addStock({
          companyId: req.companyId,
          siteId: tx.siteId,
          projectId: tx.projectId,
          materialId: tx.materialId,
          qty,
          fieldInc: { usedQty: -qty },
          session,
        });
      } else if (tx.type === 'transfer') {
        // Deduct back from destination site first (must have enough stock!), then restore source site.
        destStock = await deductStock({
          companyId: req.companyId,
          siteId: tx.toSiteId,
          materialId: tx.materialId,
          qty,
          fieldInc: { transferredInQty: -qty },
          session,
          siteName: 'the destination site (transferred stock already used)',
        });
        sourceStock = await addStock({
          companyId: req.companyId,
          siteId: tx.siteId,
          projectId: tx.projectId,
          materialId: tx.materialId,
          qty,
          fieldInc: { transferredOutQty: -qty },
          session,
        });
      } else if (tx.type === 'adjustment') {
        if (tx.direction === 'in') {
          sourceStock = await deductStock({
            companyId: req.companyId,
            siteId: tx.siteId,
            materialId: tx.materialId,
            qty,
            fieldInc: { adjustmentNetQty: -qty },
            session,
            siteName: 'the site (positive adjustment already consumed)',
          });
        } else {
          sourceStock = await addStock({
            companyId: req.companyId,
            siteId: tx.siteId,
            projectId: tx.projectId,
            materialId: tx.materialId,
            qty,
            fieldInc: { adjustmentNetQty: qty },
            session,
          });
        }
      }

      await AuditLog.create(
        [
          {
            companyId: req.companyId,
            entityType: 'inventory_transaction',
            entityId: tx._id,
            action: 'inventory_transaction_reverse',
            performedBy: req.user._id,
            performedByRole: req.user.role,
            reason,
            oldValue: { status: 'completed', type: tx.type, quantity: qty },
            newValue: {
              status: 'reversed',
              siteStockAfter: roundQty(sourceStock?.quantity || 0),
              ...(destStock ? { destSiteStockAfter: roundQty(destStock.quantity) } : {}),
            },
          },
        ],
        { session }
      );

      reversedTx = tx;
    });
  } finally {
    await session.endSession();
  }

  await reversedTx.populate(txPopulate);

  return res.json({
    message: 'Inventory transaction reversed and stock restored.',
    transaction: serializeTransaction(reversedTx, { hidePrices: false }),
    stockAfter: roundQty(sourceStock?.quantity || 0),
    ...(destStock ? { destStockAfter: roundQty(destStock.quantity) } : {}),
  });
}

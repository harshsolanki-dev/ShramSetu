import { Router } from 'express';
import {
  createMaterial,
  getSiteStock,
  listInventoryTransactions,
  listMaterials,
  recordInventoryTransaction,
  reverseInventoryTransaction,
  updateMaterial,
} from '../controllers/inventory.controller.js';
import { authorizeRoles, requireAuth } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  createMaterialSchema,
  recordInventoryTxSchema,
  reverseInventoryTxSchema,
  updateMaterialSchema,
} from '../validators/inventory.validator.js';

const router = Router();

// Workers have NO access to inventory at all.
router.use(requireAuth, authorizeRoles('company_admin', 'site_manager'));

// Materials catalog
router.get('/materials', listMaterials);
router.post(
  '/materials',
  authorizeRoles('company_admin'),
  validateBody(createMaterialSchema),
  createMaterial
);
router.patch(
  '/materials/:id',
  authorizeRoles('company_admin'),
  validateBody(updateMaterialSchema),
  updateMaterial
);

// Stock by site
router.get('/stock', getSiteStock);

// Transactions (no DELETE route — reversal only!)
router.get('/transactions', listInventoryTransactions);
router.post(
  '/transactions',
  validateBody(recordInventoryTxSchema),
  recordInventoryTransaction
);
router.post(
  '/transactions/:id/reverse',
  authorizeRoles('company_admin'),
  validateBody(reverseInventoryTxSchema),
  reverseInventoryTransaction
);

export default router;

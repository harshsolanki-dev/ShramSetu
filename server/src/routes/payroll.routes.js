import { Router } from 'express';
import {
  addAdjustment,
  approvePayroll,
  generatePayroll,
  getPayrollAuditLogs,
  getPayrollById,
  getPayrollSettings,
  listMyPayrolls,
  listPayrolls,
  recalculatePayroll,
  removeAdjustment,
  reopenPayroll,
  updatePaidLeave,
  updatePayrollSettings,
} from '../controllers/payroll.controller.js';
import {
  authorizeRoles,
  requireAuth,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  addAdjustmentSchema,
  generatePayrollSchema,
  reopenPayrollSchema,
  updatePaidLeaveSchema,
  updatePayrollSettingsSchema,
} from '../validators/payroll.validator.js';

const router = Router();

// Site Managers have NO payroll access at all.
router.use(requireAuth, authorizeRoles('company_admin', 'worker'));

// Worker own approved slips
router.get('/my', authorizeRoles('worker'), listMyPayrolls);

// Admin-only settings & listing/generation
router.get('/settings', authorizeRoles('company_admin'), getPayrollSettings);
router.patch(
  '/settings',
  authorizeRoles('company_admin'),
  validateBody(updatePayrollSettingsSchema),
  updatePayrollSettings
);
router.get('/', authorizeRoles('company_admin'), listPayrolls);
router.post(
  '/generate',
  authorizeRoles('company_admin'),
  validateBody(generatePayrollSchema),
  generatePayroll
);

// Single payroll view (Admin: any in company; Worker: own approved only)
router.get('/:id', getPayrollById);

// Admin-only Draft edits, recalc, approval & audit logs
router.post(
  '/:id/recalculate',
  authorizeRoles('company_admin'),
  recalculatePayroll
);
router.patch(
  '/:id/paid-leave',
  authorizeRoles('company_admin'),
  validateBody(updatePaidLeaveSchema),
  updatePaidLeave
);
router.post(
  '/:id/adjustments',
  authorizeRoles('company_admin'),
  validateBody(addAdjustmentSchema),
  addAdjustment
);
router.delete(
  '/:id/adjustments/:adjId',
  authorizeRoles('company_admin'),
  removeAdjustment
);
router.post(
  '/:id/approve',
  authorizeRoles('company_admin'),
  approvePayroll
);
router.post(
  '/:id/reopen',
  authorizeRoles('company_admin'),
  validateBody(reopenPayrollSchema),
  reopenPayroll
);
router.get(
  '/:id/audit-logs',
  authorizeRoles('company_admin'),
  getPayrollAuditLogs
);

export default router;

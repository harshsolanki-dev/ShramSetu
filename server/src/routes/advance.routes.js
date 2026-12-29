import { Router } from 'express';
import {
  approveAdvance,
  getAdvanceAuditLogs,
  getAdvanceById,
  getMyAdvances,
  listAdvances,
  recordAdvancePayment,
  rejectAdvance,
  requestAdvance,
} from '../controllers/advance.controller.js';
import {
  authorizeRoles,
  requireAuth,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  approveAdvanceSchema,
  recordAdvancePaymentSchema,
  rejectAdvanceSchema,
  requestAdvanceSchema,
} from '../validators/advance.validator.js';

const router = Router();

// Site Managers have NO access to advance management or payroll.
router.use(requireAuth, authorizeRoles('company_admin', 'worker'));

// Worker routes
router.get('/my', authorizeRoles('worker'), getMyAdvances);
router.post(
  '/request',
  authorizeRoles('worker'),
  validateBody(requestAdvanceSchema),
  requestAdvance
);

// Admin list
router.get('/', authorizeRoles('company_admin'), listAdvances);

// Single read (Admin: any in company; Worker: own only)
router.get('/:id', getAdvanceById);

// Admin actions
router.post(
  '/:id/approve',
  authorizeRoles('company_admin'),
  validateBody(approveAdvanceSchema),
  approveAdvance
);
router.post(
  '/:id/reject',
  authorizeRoles('company_admin'),
  validateBody(rejectAdvanceSchema),
  rejectAdvance
);
router.post(
  '/:id/pay',
  authorizeRoles('company_admin'),
  validateBody(recordAdvancePaymentSchema),
  recordAdvancePayment
);
router.get(
  '/:id/audit-logs',
  authorizeRoles('company_admin'),
  getAdvanceAuditLogs
);

export default router;

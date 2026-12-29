import { Router } from 'express';
import {
  listMySalaryPayments,
  listSalaryPayments,
  recordSalaryPayment,
  reverseSalaryPayment,
} from '../controllers/payment.controller.js';
import {
  authorizeRoles,
  requireAuth,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  recordSalaryPaymentSchema,
  reverseSalaryPaymentSchema,
} from '../validators/payment.validator.js';

const router = Router();

// Site Managers have NO access to salary payments.
router.use(requireAuth, authorizeRoles('company_admin', 'worker'));

// Worker own payment history
router.get('/my', authorizeRoles('worker'), listMySalaryPayments);

// Admin routes (no DELETE endpoint — wrong payments are reversed with a reason)
router.get('/', authorizeRoles('company_admin'), listSalaryPayments);
router.post(
  '/',
  authorizeRoles('company_admin'),
  validateBody(recordSalaryPaymentSchema),
  recordSalaryPayment
);
router.post(
  '/:id/reverse',
  authorizeRoles('company_admin'),
  validateBody(reverseSalaryPaymentSchema),
  reverseSalaryPayment
);

export default router;

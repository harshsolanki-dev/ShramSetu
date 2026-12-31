import { Router } from 'express';
import {
  approveLeaveRequest,
  cancelLeaveRequest,
  createLeaveRequest,
  listLeaveRequests,
  listMyLeaveRequests,
  rejectLeaveRequest,
} from '../controllers/leave.controller.js';
import {
  authorizeRoles,
  requireAuth,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  createLeaveRequestSchema,
  rejectLeaveRequestSchema,
} from '../validators/leave.validator.js';

const router = Router();

router.use(requireAuth);

// Worker routes
router.get('/my', authorizeRoles('worker'), listMyLeaveRequests);
router.post(
  '/',
  authorizeRoles('worker'),
  validateBody(createLeaveRequestSchema),
  createLeaveRequest
);
router.post('/:id/cancel', authorizeRoles('worker'), cancelLeaveRequest);

// Admin & Site Manager routes
router.get(
  '/',
  authorizeRoles('company_admin', 'site_manager'),
  listLeaveRequests
);
router.post(
  '/:id/approve',
  authorizeRoles('company_admin', 'site_manager'),
  approveLeaveRequest
);
router.post(
  '/:id/reject',
  authorizeRoles('company_admin', 'site_manager'),
  validateBody(rejectLeaveRequestSchema),
  rejectLeaveRequest
);

export default router;

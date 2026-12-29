import { Router } from 'express';
import {
  createWorker,
  getMyWorkerProfile,
  getWorkerById,
  listAvailableLogins,
  listMySiteWorkers,
  listWorkers,
  updateWorker,
  updateWorkerStatus,
} from '../controllers/worker.controller.js';
import {
  authorizeRoles,
  requireAuth,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  createWorkerSchema,
  updateWorkerSchema,
  updateWorkerStatusSchema,
} from '../validators/worker.validator.js';

const router = Router();

router.use(requireAuth);

// Specific routes must come BEFORE '/:id'.
router.get('/me', authorizeRoles('worker'), getMyWorkerProfile);
router.get(
  '/available-logins',
  authorizeRoles('company_admin'),
  listAvailableLogins
);
router.get('/my', authorizeRoles('site_manager'), listMySiteWorkers);

// List: Admin (all company workers with wage) or Site Manager (assigned sites, no wage).
router.get('/', authorizeRoles('company_admin', 'site_manager'), listWorkers);

// View single worker: Admin (any in company), Site Manager (assigned site, no wage), Worker (own only).
router.get('/:id', getWorkerById);

// Admin-only mutations.
router.post(
  '/',
  authorizeRoles('company_admin'),
  validateBody(createWorkerSchema),
  createWorker
);
router.patch(
  '/:id',
  authorizeRoles('company_admin'),
  validateBody(updateWorkerSchema),
  updateWorker
);
router.patch(
  '/:id/status',
  authorizeRoles('company_admin'),
  validateBody(updateWorkerStatusSchema),
  updateWorkerStatus
);

export default router;

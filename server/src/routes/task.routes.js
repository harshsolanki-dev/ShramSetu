import { Router } from 'express';
import {
  createTask,
  getMyTasks,
  getTaskAuditLogs,
  getTaskById,
  getWorkerSuggestions,
  listTasks,
  reopenTask,
  updateTask,
  updateTaskStatus,
} from '../controllers/task.controller.js';
import { authorizeRoles, requireAuth } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  createTaskSchema,
  reopenTaskSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
} from '../validators/task.validator.js';

const router = Router();

router.use(requireAuth);

// Worker: own assigned tasks
router.get('/my', authorizeRoles('worker'), getMyTasks);

// Admin & Site Manager: rule-based worker suggestions
router.get(
  '/suggestions',
  authorizeRoles('company_admin', 'site_manager'),
  getWorkerSuggestions
);

// Admin & Site Manager: list & create tasks
router.get('/', authorizeRoles('company_admin', 'site_manager'), listTasks);
router.post(
  '/',
  authorizeRoles('company_admin', 'site_manager'),
  validateBody(createTaskSchema),
  createTask
);

// Single task view (Admin: all, Manager: assigned sites, Worker: own assigned tasks only)
router.get(
  '/:id',
  authorizeRoles('company_admin', 'site_manager', 'worker'),
  getTaskById
);

// Admin & Site Manager: edit task details / assignments
router.patch(
  '/:id',
  authorizeRoles('company_admin', 'site_manager'),
  validateBody(updateTaskSchema),
  updateTask
);

// Status update (Admin/Manager: flexible; Worker: Assigned -> In Progress -> Completed only)
router.patch(
  '/:id/status',
  authorizeRoles('company_admin', 'site_manager', 'worker'),
  validateBody(updateTaskStatusSchema),
  updateTaskStatus
);

// Admin & Site Manager: reopen Completed task with required reason
router.post(
  '/:id/reopen',
  authorizeRoles('company_admin', 'site_manager'),
  validateBody(reopenTaskSchema),
  reopenTask
);

// Admin & Site Manager: task audit logs
router.get(
  '/:id/audit-logs',
  authorizeRoles('company_admin', 'site_manager'),
  getTaskAuditLogs
);

export default router;

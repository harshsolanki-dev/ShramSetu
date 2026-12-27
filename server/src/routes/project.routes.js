import { Router } from 'express';
import {
  archiveProject,
  createProject,
  getProjectById,
  listProjects,
  updateProject,
} from '../controllers/project.controller.js';
import {
  authorizeRoles,
  requireAuth,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  archiveSchema,
  createProjectSchema,
  updateProjectSchema,
} from '../validators/projectSite.validator.js';

const router = Router();

// Workers have no access to projects.
router.use(requireAuth, authorizeRoles('company_admin', 'site_manager'));

router.get('/', listProjects);
router.get('/:id', getProjectById);

// Only Company Admin can create, edit, or archive projects.
router.post(
  '/',
  authorizeRoles('company_admin'),
  validateBody(createProjectSchema),
  createProject
);
router.patch(
  '/:id',
  authorizeRoles('company_admin'),
  validateBody(updateProjectSchema),
  updateProject
);
router.patch(
  '/:id/archive',
  authorizeRoles('company_admin'),
  validateBody(archiveSchema),
  archiveProject
);

export default router;

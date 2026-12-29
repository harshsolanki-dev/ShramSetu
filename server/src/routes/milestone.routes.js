import { Router } from 'express';
import {
  createMilestone,
  getProgressSummary,
  updateMilestone,
} from '../controllers/milestone.controller.js';
import { authorizeRoles, requireAuth } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  createMilestoneSchema,
  updateMilestoneSchema,
} from '../validators/milestone.validator.js';

const router = Router();

// Workers have NO access to milestones & progress.
router.use(requireAuth, authorizeRoles('company_admin', 'site_manager'));

router.get('/summary', getProgressSummary);
router.post('/', validateBody(createMilestoneSchema), createMilestone);
router.patch('/:id', validateBody(updateMilestoneSchema), updateMilestone);

export default router;

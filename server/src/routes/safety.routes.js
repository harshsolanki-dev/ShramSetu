import { Router } from 'express';
import {
  createIncident,
  listChecklists,
  listIncidents,
  saveChecklist,
  updateIncident,
} from '../controllers/safety.controller.js';
import { authorizeRoles, requireAuth } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  createIncidentSchema,
  saveChecklistSchema,
  updateIncidentSchema,
} from '../validators/safety.validator.js';

const router = Router();

// Workers have NO access to safety checklists or incidents.
router.use(requireAuth, authorizeRoles('company_admin', 'site_manager'));

router.get('/checklists', listChecklists);
router.post('/checklists', validateBody(saveChecklistSchema), saveChecklist);

router.get('/incidents', listIncidents);
router.post('/incidents', validateBody(createIncidentSchema), createIncident);
router.patch('/incidents/:id', validateBody(updateIncidentSchema), updateIncident);

export default router;

import { Router } from 'express';
import { getDashboard, getReport } from '../controllers/report.controller.js';
import { authorizeRoles, requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

// Workers have NO access to company/site dashboards or reports.
router.use(requireAuth, authorizeRoles('company_admin', 'site_manager'));

router.get('/dashboard', getDashboard);
router.get('/:type', getReport);

export default router;

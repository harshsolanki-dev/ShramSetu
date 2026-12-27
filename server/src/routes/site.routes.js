import { Router } from 'express';
import {
  archiveSite,
  createSite,
  getSiteById,
  listMySites,
  listSites,
  updateSite,
} from '../controllers/site.controller.js';
import {
  authorizeRoles,
  requireAuth,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  archiveSchema,
  createSiteSchema,
  updateSiteSchema,
} from '../validators/projectSite.validator.js';

const router = Router();

// Workers have no access to sites.
router.use(requireAuth, authorizeRoles('company_admin', 'site_manager'));

router.get('/', listSites);
router.get('/my', listMySites);
router.get('/:id', getSiteById);

// Only Company Admin can create, edit, or archive sites.
router.post(
  '/',
  authorizeRoles('company_admin'),
  validateBody(createSiteSchema),
  createSite
);
router.patch(
  '/:id',
  authorizeRoles('company_admin'),
  validateBody(updateSiteSchema),
  updateSite
);
router.patch(
  '/:id/archive',
  authorizeRoles('company_admin'),
  validateBody(archiveSchema),
  archiveSite
);

export default router;

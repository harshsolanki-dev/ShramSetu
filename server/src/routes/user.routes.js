import { Router } from 'express';
import {
  createUser,
  getUserById,
  listUsers,
  resetUserPassword,
  updateUserStatus,
} from '../controllers/user.controller.js';
import {
  authorizeRoles,
  requireAuth,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  createUserSchema,
  resetPasswordSchema,
  updateUserStatusSchema,
} from '../validators/auth.validator.js';

const router = Router();

// All user-management endpoints require an authenticated Company Admin.
router.use(requireAuth, authorizeRoles('company_admin'));

router.get('/', listUsers);
router.get('/:id', getUserById);
router.post('/', validateBody(createUserSchema), createUser);
router.patch(
  '/:id/reset-password',
  validateBody(resetPasswordSchema),
  resetUserPassword
);
router.patch(
  '/:id/status',
  validateBody(updateUserStatusSchema),
  updateUserStatus
);

export default router;

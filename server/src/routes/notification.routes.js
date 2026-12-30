import { Router } from 'express';
import {
  getMyNotificationById,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../controllers/notification.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', listMyNotifications);
router.patch('/read-all', markAllNotificationsRead);
router.get('/:id', getMyNotificationById);
router.patch('/:id/read', markNotificationRead);

export default router;

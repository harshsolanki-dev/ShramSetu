import { Router } from 'express';
import {
  checkIn,
  checkOut,
  getAttendanceAuditLogs,
  getDailyAttendance,
  getMonthlyAttendance,
  getMyAttendance,
  getSettings,
  getSiteQr,
  manualMarkAttendance,
  updateSettings,
} from '../controllers/attendance.controller.js';
import {
  authorizeRoles,
  requireAuth,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  manualAttendanceSchema,
  punchSchema,
  updateAttendanceSettingsSchema,
} from '../validators/attendance.validator.js';

const router = Router();

router.use(requireAuth);

// Shift & attendance policy settings
router.get('/settings', getSettings);
router.patch(
  '/settings',
  authorizeRoles('company_admin'),
  validateBody(updateAttendanceSettingsSchema),
  updateSettings
);

// Site QR (Admin or assigned Site Manager)
router.get(
  '/sites/:siteId/qr',
  authorizeRoles('company_admin', 'site_manager'),
  getSiteQr
);

// Worker self-service QR + GPS attendance
router.post(
  '/check-in',
  authorizeRoles('worker'),
  validateBody(punchSchema),
  checkIn
);
router.post(
  '/check-out',
  authorizeRoles('worker'),
  validateBody(punchSchema),
  checkOut
);
router.get('/me', authorizeRoles('worker'), getMyAttendance);

// Admin & Site Manager views + manual marking
router.get(
  '/daily',
  authorizeRoles('company_admin', 'site_manager'),
  getDailyAttendance
);
router.get(
  '/monthly',
  authorizeRoles('company_admin', 'site_manager'),
  getMonthlyAttendance
);
router.post(
  '/manual',
  authorizeRoles('company_admin', 'site_manager'),
  validateBody(manualAttendanceSchema),
  manualMarkAttendance
);
router.get(
  '/:id/audit-logs',
  authorizeRoles('company_admin', 'site_manager'),
  getAttendanceAuditLogs
);

export default router;

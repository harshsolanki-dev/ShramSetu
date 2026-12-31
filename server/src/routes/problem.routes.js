import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  assignProblemReport,
  createLinkedTaskFromProblem,
  createProblemReport,
  getProblemModuleConfig,
  getProblemReportById,
  listMyProblemReports,
  listProblemMessages,
  listProblemReports,
  markProblemMessagesRead,
  rejectProblemReport,
  reopenProblemReport,
  resolveProblemReport,
  retryProblemAiAnalysis,
  reviewProblemReport,
  sendProblemMessage,
  startProblemProgress,
  verifyAndCloseProblemReport,
} from '../controllers/problem.controller.js';
import { authorizeRoles, requireAuth } from '../middleware/auth.middleware.js';
import { handleProblemPhotoUpload } from '../middleware/problemUpload.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  assignProblemSchema,
  createProblemReportSchema,
  reasonActionSchema,
  resolveProblemSchema,
  reviewProblemSchema,
  verifyCloseProblemSchema,
} from '../validators/problem.validator.js';

const problemAiRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user?._id || 'anon'),
  handler: (_req, res) => {
    res.status(429).json({
      error: 'Too Many Requests',
      message:
        'Too many problem report / AI analysis requests. Please wait a few minutes before submitting or retrying again.',
    });
  },
});

const router = Router();

router.use(requireAuth);

router.get('/config', getProblemModuleConfig);
router.get('/my', authorizeRoles('worker'), listMyProblemReports);
router.get(
  '/',
  authorizeRoles('company_admin', 'site_manager'),
  listProblemReports
);
router.post(
  '/',
  authorizeRoles('worker', 'site_manager', 'company_admin'),
  problemAiRateLimiter,
  handleProblemPhotoUpload('photos'),
  validateBody(createProblemReportSchema),
  createProblemReport
);
router.get(
  '/:id',
  authorizeRoles('company_admin', 'site_manager', 'worker'),
  getProblemReportById
);
router.post(
  '/:id/retry-ai',
  authorizeRoles('company_admin', 'site_manager', 'worker'),
  problemAiRateLimiter,
  retryProblemAiAnalysis
);

// Stage 3: Review, Assignment, Progress, Resolution, Verify & Close, Reopen, Reject
router.patch(
  '/:id/review',
  authorizeRoles('company_admin', 'site_manager'),
  validateBody(reviewProblemSchema),
  reviewProblemReport
);
router.post(
  '/:id/assign',
  authorizeRoles('company_admin', 'site_manager'),
  validateBody(assignProblemSchema),
  assignProblemReport
);
router.post(
  '/:id/start',
  authorizeRoles('company_admin', 'site_manager', 'worker'),
  startProblemProgress
);
router.post(
  '/:id/resolve',
  authorizeRoles('company_admin', 'site_manager', 'worker'),
  handleProblemPhotoUpload('afterPhotos'),
  validateBody(resolveProblemSchema),
  resolveProblemReport
);
router.post(
  '/:id/verify-close',
  authorizeRoles('company_admin'), // ONLY Admin can verify & close!
  validateBody(verifyCloseProblemSchema),
  verifyAndCloseProblemReport
);
router.post(
  '/:id/reopen',
  authorizeRoles('company_admin', 'site_manager'),
  validateBody(reasonActionSchema),
  reopenProblemReport
);
router.post(
  '/:id/reject',
  authorizeRoles('company_admin', 'site_manager'),
  validateBody(reasonActionSchema),
  rejectProblemReport
);

// Stage 4: Per-report messaging (text + private images + read status)
router.get(
  '/:id/messages',
  authorizeRoles('company_admin', 'site_manager', 'worker'),
  listProblemMessages
);
router.post(
  '/:id/messages',
  authorizeRoles('company_admin', 'site_manager', 'worker'),
  handleProblemPhotoUpload('attachments'),
  sendProblemMessage
);
router.patch(
  '/:id/messages/read',
  authorizeRoles('company_admin', 'site_manager', 'worker'),
  markProblemMessagesRead
);

// Stage 5: Create linked repair Task from problem report
router.post(
  '/:id/create-task',
  authorizeRoles('company_admin', 'site_manager'),
  createLinkedTaskFromProblem
);

export default router;

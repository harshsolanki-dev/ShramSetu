import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { chatWithAi, getAiStatus } from '../controllers/ai.controller.js';
import { authorizeRoles, requireAuth } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';

const chatSchema = z.object({
  question: z
    .string({ error: 'Please enter a question.' })
    .trim()
    .min(3, 'Question must be at least 3 characters.')
    .max(600, 'Question cannot exceed 600 characters.'),
});

const aiChatRateLimiter = rateLimit({
  windowMs: env.aiRateLimitWindowMs,
  max: env.aiRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user?._id || 'anon'),
  handler: (_req, res) => {
    res.status(429).json({
      error: 'Too Many Requests',
      message: `AI Assistant rate limit reached (${env.aiRateLimitMax} questions per minute). Please wait a moment and try again.`,
    });
  },
});

const router = Router();

// Company Admin and Site Manager (Workers get 403).
// Site Manager is strictly scoped to assigned sites with zero financial/payroll tools.
router.use(requireAuth, authorizeRoles('company_admin', 'site_manager'));

router.get('/status', getAiStatus);
router.post('/chat', aiChatRateLimiter, validateBody(chatSchema), chatWithAi);

export default router;

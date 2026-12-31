import { z } from 'zod';
import { LEAVE_TYPES } from '../models/leaveRequest.model.js';

const isoDateSchema = z
  .string({ error: 'Date is required' })
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

export const createLeaveRequestSchema = z.object({
  fromDate: isoDateSchema,
  toDate: isoDateSchema,
  leaveType: z.enum(LEAVE_TYPES, {
    error: `Leave type must be one of: ${LEAVE_TYPES.join(', ')}`,
  }),
  reason: z
    .string({ error: 'Please provide a reason for leave' })
    .trim()
    .min(3, 'Reason must be at least 3 characters')
    .max(500, 'Reason cannot exceed 500 characters'),
});

export const rejectLeaveRequestSchema = z.object({
  reason: z
    .string({ error: 'Rejection reason is required' })
    .trim()
    .min(3, 'Rejection reason must be at least 3 characters')
    .max(400, 'Rejection reason cannot exceed 400 characters'),
});

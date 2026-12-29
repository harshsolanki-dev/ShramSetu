import { z } from 'zod';
import { MILESTONE_STATUSES } from '../models/milestone.model.js';

const dateStringSchema = z
  .string({ error: 'Date is required' })
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Please provide a valid date',
  });

export const createMilestoneSchema = z.object({
  siteId: z.string({ error: 'Site is required' }).trim().min(1, 'Site is required'),
  title: z
    .string({ error: 'Milestone title is required' })
    .trim()
    .min(2, 'Title must be at least 2 characters')
    .max(150, 'Title cannot exceed 150 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description cannot exceed 500 characters')
    .optional()
    .default(''),
  deadline: dateStringSchema,
  weight: z
    .coerce.number({ error: 'Weight is required' })
    .refine((v) => Number.isFinite(v) && v > 0, 'Weight must be greater than 0'),
  status: z.enum(MILESTONE_STATUSES).optional().default('Pending'),
  completedDate: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((val) => !val || !Number.isNaN(Date.parse(val)), {
      message: 'Please provide a valid completed date',
    }),
});

export const updateMilestoneSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Title must be at least 2 characters')
      .max(150, 'Title cannot exceed 150 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, 'Description cannot exceed 500 characters')
      .optional(),
    deadline: dateStringSchema.optional(),
    weight: z
      .coerce.number()
      .refine((v) => Number.isFinite(v) && v > 0, 'Weight must be greater than 0')
      .optional(),
    status: z.enum(MILESTONE_STATUSES).optional(),
    completedDate: z
      .string()
      .trim()
      .optional()
      .nullable()
      .refine((val) => !val || !Number.isNaN(Date.parse(val)), {
        message: 'Please provide a valid completed date',
      }),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

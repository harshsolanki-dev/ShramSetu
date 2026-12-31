import { z } from 'zod';
import {
  PROBLEM_CATEGORIES,
  PROBLEM_SEVERITIES,
} from '../models/problemReport.model.js';

export const createProblemReportSchema = z.object({
  title: z
    .string({ error: 'Problem title is required' })
    .trim()
    .min(3, 'Title must be at least 3 characters')
    .max(160, 'Title cannot exceed 160 characters'),
  description: z
    .string({ error: 'Problem description is required' })
    .trim()
    .min(5, 'Description must be at least 5 characters')
    .max(2000, 'Description cannot exceed 2000 characters'),
  category: z
    .enum(PROBLEM_CATEGORIES, {
      error: 'Please choose a valid problem category',
    })
    .optional()
    .default('other_unidentified'),
  siteId: z.string().trim().optional(),
});

export const reviewProblemSchema = z.object({
  correctedCategory: z.enum([...PROBLEM_CATEGORIES, '']).optional().default(''),
  correctedSeverity: z.enum([...PROBLEM_SEVERITIES, '']).optional().default(''),
  reviewNotes: z
    .string()
    .trim()
    .max(1000, 'Review notes cannot exceed 1000 characters')
    .optional()
    .default(''),
});

export const assignProblemSchema = z.object({
  assigneeType: z.enum(['site_manager', 'worker'], {
    error: 'Assignee type must be site_manager or worker',
  }),
  assigneeId: z
    .string({ error: 'Please select a person to assign' })
    .trim()
    .min(1, 'Please select a person to assign'),
  notes: z
    .string()
    .trim()
    .max(500, 'Assignment notes cannot exceed 500 characters')
    .optional()
    .default(''),
});

export const resolveProblemSchema = z.object({
  notes: z
    .string({ error: 'Resolution notes are required' })
    .trim()
    .min(3, 'Resolution notes must be at least 3 characters')
    .max(2000, 'Resolution notes cannot exceed 2000 characters'),
});

export const reasonActionSchema = z.object({
  reason: z
    .string({ error: 'Reason is required' })
    .trim()
    .min(3, 'Reason must be at least 3 characters')
    .max(500, 'Reason cannot exceed 500 characters'),
});

export const verifyCloseProblemSchema = z.object({
  notes: z
    .string()
    .trim()
    .max(500, 'Verification notes cannot exceed 500 characters')
    .optional()
    .default(''),
});

import { z } from 'zod';
import { WORKER_STATUSES, WORKER_TYPES } from '../models/worker.model.js';

export function normalizePhone(raw) {
  const trimmed = String(raw || '').trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  return hasPlus ? `+${digits}` : digits;
}

const phoneSchema = z
  .string({ error: 'Phone number is required' })
  .trim()
  .transform(normalizePhone)
  .refine((val) => {
    const digits = val.replace(/\D/g, '');
    return digits.length >= 7 && digits.length <= 15;
  }, 'Please enter a valid phone number (7-15 digits)');

const dateStringSchema = z
  .string({ error: 'Date is required' })
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Please provide a valid date',
  });

const optionalDateStringSchema = z
  .string()
  .trim()
  .refine((val) => val === '' || !Number.isNaN(Date.parse(val)), {
    message: 'Please provide a valid date',
  })
  .optional();

const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[A-Z0-9][A-Z0-9_-]{1,29}$/,
    'Worker code must be 2-30 characters (letters, numbers, hyphens, or underscores)'
  );

const positiveWageSchema = z
  .coerce.number({ error: 'Wage / salary must be a number' })
  .refine((v) => Number.isFinite(v), 'Wage / salary must be a valid number')
  .refine((v) => v > 0, 'Wage / salary must be greater than 0');

export const createWorkerSchema = z.object({
  workerCode: codeSchema.optional().or(z.literal('')),
  name: z
    .string({ error: 'Worker name is required' })
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name cannot exceed 100 characters'),
  phone: phoneSchema,
  address: z
    .string()
    .trim()
    .max(300, 'Address cannot exceed 300 characters')
    .optional()
    .or(z.literal('')),
  designation: z
    .string({ error: 'Designation is required' })
    .trim()
    .min(2, 'Designation must be at least 2 characters')
    .max(80, 'Designation cannot exceed 80 characters'),
  joiningDate: dateStringSchema,
  workerType: z.enum(WORKER_TYPES, {
    error: 'Worker type must be monthly or daily',
  }),
  wageAmount: positiveWageSchema,
  wageEffectiveDate: optionalDateStringSchema,
  wageNotes: z
    .string()
    .trim()
    .max(200, 'Wage notes cannot exceed 200 characters')
    .optional()
    .or(z.literal('')),
  assignedSiteId: z
    .string({ error: 'Assigned site is required' })
    .trim()
    .min(1, 'Assigned site is required'),
  userId: z.string().trim().nullable().optional(),
});

export const updateWorkerSchema = z
  .object({
    workerCode: codeSchema.optional(),
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(100, 'Name cannot exceed 100 characters')
      .optional(),
    phone: phoneSchema.optional(),
    address: z
      .string()
      .trim()
      .max(300, 'Address cannot exceed 300 characters')
      .optional(),
    designation: z
      .string()
      .trim()
      .min(2, 'Designation must be at least 2 characters')
      .max(80, 'Designation cannot exceed 80 characters')
      .optional(),
    joiningDate: dateStringSchema.optional(),
    workerType: z
      .enum(WORKER_TYPES, {
        error: 'Worker type must be monthly or daily',
      })
      .optional(),
    wageAmount: positiveWageSchema.optional(),
    wageEffectiveDate: optionalDateStringSchema,
    wageNotes: z
      .string()
      .trim()
      .max(200, 'Wage notes cannot exceed 200 characters')
      .optional(),
    assignedSiteId: z
      .string()
      .trim()
      .min(1, 'Assigned site cannot be empty')
      .optional(),
    userId: z.string().trim().nullable().optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    'Please provide at least one field to update'
  );

export const updateWorkerStatusSchema = z.object({
  status: z.enum(WORKER_STATUSES, {
    error: 'Status must be active or inactive',
  }),
});

import { z } from 'zod';

export const generatePayrollSchema = z.object({
  month: z
    .string({ error: 'Month is required' })
    .trim()
    .regex(/^\d{4}-\d{2}$/, 'Month must be in YYYY-MM format'),
  workerId: z.string().trim().optional().or(z.literal('')),
});

export const addAdjustmentSchema = z.object({
  type: z.enum(['bonus', 'deduction'], {
    error: 'Adjustment type must be bonus or deduction',
  }),
  amount: z
    .coerce.number({ error: 'Amount must be a number' })
    .refine((v) => Number.isFinite(v) && v > 0, 'Amount must be greater than 0'),
  reason: z
    .string({ error: 'Reason is required' })
    .trim()
    .min(3, 'Reason must be at least 3 characters')
    .max(200, 'Reason cannot exceed 200 characters'),
});

export const updatePaidLeaveSchema = z.object({
  paidLeaveDays: z
    .coerce.number({ error: 'Paid leave days must be a number' })
    .refine((v) => Number.isFinite(v) && v >= 0 && v <= 31, 'Paid leave days must be between 0 and 31'),
  reason: z
    .string({ error: 'Reason is required' })
    .trim()
    .min(3, 'Reason must be at least 3 characters')
    .max(200, 'Reason cannot exceed 200 characters'),
});

export const reopenPayrollSchema = z.object({
  reason: z
    .string({ error: 'Reason is required to reopen an approved payroll' })
    .trim()
    .min(3, 'Reason must be at least 3 characters')
    .max(300, 'Reason cannot exceed 300 characters'),
});

export const updatePayrollSettingsSchema = z
  .object({
    weeklyOffDays: z
      .array(z.number().int().min(0).max(6))
      .max(6, 'Cannot mark all 7 days as weekly off')
      .optional(),
    holidays: z
      .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Each holiday must be YYYY-MM-DD'))
      .optional(),
    paidLeaveDays: z
      .coerce.number()
      .min(0, 'Paid leave cannot be negative')
      .max(31, 'Paid leave cannot exceed 31 days')
      .optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    'Please provide at least one setting to update'
  );

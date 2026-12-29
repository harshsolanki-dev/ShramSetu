import { z } from 'zod';

const MANUAL_PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer'];

export const requestAdvanceSchema = z.object({
  amountRequested: z
    .coerce.number({ error: 'Advance amount is required' })
    .refine((v) => Number.isFinite(v) && v >= 1, 'Advance amount must be at least ₹1'),
  reason: z
    .string()
    .trim()
    .max(300, 'Reason cannot exceed 300 characters')
    .optional()
    .or(z.literal('')),
});

export const approveAdvanceSchema = z.object({
  amountApproved: z
    .coerce.number()
    .refine((v) => Number.isFinite(v) && v >= 1, 'Approved amount must be at least ₹1')
    .optional(),
  allowOverride: z.boolean().optional().default(false),
  overrideReason: z
    .string()
    .trim()
    .max(300, 'Override reason cannot exceed 300 characters')
    .optional()
    .or(z.literal('')),
});

export const rejectAdvanceSchema = z.object({
  rejectionReason: z
    .string({ error: 'Rejection reason is required' })
    .trim()
    .min(3, 'Rejection reason must be at least 3 characters')
    .max(300, 'Rejection reason cannot exceed 300 characters'),
});

export const recordAdvancePaymentSchema = z.object({
  amountPaid: z
    .coerce.number({ error: 'Actual paid amount is required' })
    .refine((v) => Number.isFinite(v) && v >= 1, 'Paid amount must be at least ₹1'),
  paymentDate: z
    .string({ error: 'Payment date is required' })
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Please provide a valid payment date'),
  paymentMethod: z.enum(MANUAL_PAYMENT_METHODS, {
    error: 'Payment method must be Cash, UPI, or Bank Transfer',
  }),
  transactionReference: z
    .string()
    .trim()
    .max(100, 'Transaction reference cannot exceed 100 characters')
    .optional()
    .or(z.literal('')),
});

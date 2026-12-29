import { z } from 'zod';
import { SALARY_PAYMENT_METHODS } from '../models/transaction.model.js';

export const recordSalaryPaymentSchema = z.object({
  payrollId: z
    .string({ error: 'Payroll ID is required' })
    .trim()
    .min(1, 'Payroll ID is required'),
  amount: z
    .coerce.number({ error: 'Payment amount is required' })
    .refine((v) => Number.isFinite(v) && v >= 0.01, 'Amount must be greater than 0'),
  paymentDate: z
    .string({ error: 'Payment date is required' })
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Please provide a valid payment date'),
  paymentMethod: z.enum(SALARY_PAYMENT_METHODS, {
    error: 'Payment method must be Cash, Bank Transfer, or UPI',
  }),
  referenceNumber: z
    .string()
    .trim()
    .max(100, 'Reference number cannot exceed 100 characters')
    .optional()
    .or(z.literal('')),
  notes: z
    .string()
    .trim()
    .max(300, 'Notes cannot exceed 300 characters')
    .optional()
    .or(z.literal('')),
  idempotencyKey: z
    .string()
    .trim()
    .max(100)
    .optional()
    .or(z.literal('')),
});

export const reverseSalaryPaymentSchema = z.object({
  reason: z
    .string({ error: 'Reversal reason is required' })
    .trim()
    .min(3, 'Reversal reason must be at least 3 characters')
    .max(300, 'Reversal reason cannot exceed 300 characters'),
});

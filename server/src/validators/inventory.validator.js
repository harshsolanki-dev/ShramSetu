import { z } from 'zod';
import {
  INVENTORY_TX_DIRECTIONS,
  INVENTORY_TX_TYPES,
} from '../models/inventoryTransaction.model.js';

export const createMaterialSchema = z.object({
  name: z
    .string({ error: 'Material name is required' })
    .trim()
    .min(2, 'Material name must be at least 2 characters')
    .max(120, 'Material name cannot exceed 120 characters'),
  category: z
    .string()
    .trim()
    .max(60, 'Category cannot exceed 60 characters')
    .optional()
    .default('General'),
  unit: z
    .string({ error: 'Unit is required' })
    .trim()
    .min(1, 'Unit is required')
    .max(30, 'Unit cannot exceed 30 characters'),
  minStockLevel: z
    .coerce.number({ error: 'Minimum stock level must be a number' })
    .refine((v) => Number.isFinite(v) && v >= 0, 'Minimum stock level cannot be negative')
    .optional()
    .default(0),
});

export const updateMaterialSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Material name must be at least 2 characters')
      .max(120, 'Material name cannot exceed 120 characters')
      .optional(),
    category: z
      .string()
      .trim()
      .max(60, 'Category cannot exceed 60 characters')
      .optional(),
    unit: z
      .string()
      .trim()
      .min(1, 'Unit is required')
      .max(30, 'Unit cannot exceed 30 characters')
      .optional(),
    minStockLevel: z
      .coerce.number()
      .refine((v) => Number.isFinite(v) && v >= 0, 'Minimum stock level cannot be negative')
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const recordInventoryTxSchema = z
  .object({
    materialId: z
      .string({ error: 'Material is required' })
      .trim()
      .min(1, 'Material is required'),
    siteId: z
      .string({ error: 'Site is required' })
      .trim()
      .min(1, 'Site is required'),
    toSiteId: z.string().trim().optional().nullable(),
    type: z.enum(INVENTORY_TX_TYPES, {
      error:
        'Transaction type must be opening, purchase, usage, transfer, or adjustment',
    }),
    direction: z.enum(INVENTORY_TX_DIRECTIONS).optional(),
    quantity: z
      .coerce.number({ error: 'Quantity is required' })
      .refine((v) => Number.isFinite(v) && v > 0, 'Quantity must be greater than 0'),
    unitPrice: z
      .union([z.literal(''), z.null(), z.coerce.number()])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v))
      .refine(
        (v) => v === null || (Number.isFinite(v) && v >= 0),
        'Unit price cannot be negative'
      ),
    supplierName: z
      .string()
      .trim()
      .max(120, 'Supplier name cannot exceed 120 characters')
      .optional()
      .default(''),
    referenceNumber: z
      .string()
      .trim()
      .max(80, 'Reference number cannot exceed 80 characters')
      .optional()
      .default(''),
    reason: z
      .string()
      .trim()
      .max(300, 'Reason cannot exceed 300 characters')
      .optional()
      .default(''),
    notes: z
      .string()
      .trim()
      .max(300, 'Notes cannot exceed 300 characters')
      .optional()
      .default(''),
    transactionDate: z
      .string()
      .trim()
      .optional()
      .refine((val) => !val || !Number.isNaN(Date.parse(val)), {
        message: 'Please provide a valid transaction date',
      }),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'transfer') {
      if (!data.toSiteId) {
        ctx.addIssue({
          code: 'custom',
          path: ['toSiteId'],
          message: 'Destination site is required for a transfer',
        });
      } else if (data.toSiteId === data.siteId) {
        ctx.addIssue({
          code: 'custom',
          path: ['toSiteId'],
          message: 'Source and destination sites must be different',
        });
      }
    }
    if (data.type === 'adjustment') {
      if (!data.direction) {
        ctx.addIssue({
          code: 'custom',
          path: ['direction'],
          message: 'Adjustment direction (in / out) is required',
        });
      }
      if (!data.reason || data.reason.trim().length < 3) {
        ctx.addIssue({
          code: 'custom',
          path: ['reason'],
          message: 'A reason (at least 3 characters) is required for stock adjustments',
        });
      }
    }
  });

export const reverseInventoryTxSchema = z.object({
  reason: z
    .string({ error: 'Reason is required to reverse a transaction' })
    .trim()
    .min(3, 'Reason must be at least 3 characters')
    .max(300, 'Reason cannot exceed 300 characters'),
});

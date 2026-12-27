import { z } from 'zod';
import { PROJECT_STATUSES } from '../models/project.model.js';

const dateStringSchema = z
  .string({ error: 'Date is required' })
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Please provide a valid date',
  });

const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[A-Z0-9][A-Z0-9_-]{1,29}$/,
    'Code must be 2-30 characters (letters, numbers, hyphens, or underscores)'
  );

const latitudeSchema = z
  .coerce.number({ error: 'Latitude must be a number' })
  .refine((v) => Number.isFinite(v), 'Latitude must be a valid number')
  .refine((v) => v >= -90 && v <= 90, 'Latitude must be between -90 and 90');

const longitudeSchema = z
  .coerce.number({ error: 'Longitude must be a number' })
  .refine((v) => Number.isFinite(v), 'Longitude must be a valid number')
  .refine(
    (v) => v >= -180 && v <= 180,
    'Longitude must be between -180 and 180'
  );

const radiusSchema = z
  .coerce.number({ error: 'Attendance radius must be a number' })
  .refine((v) => Number.isFinite(v), 'Attendance radius must be a valid number')
  .refine((v) => v > 0, 'Attendance radius must be greater than 0 metres')
  .refine(
    (v) => v <= 5000,
    'Attendance radius cannot exceed 5000 metres'
  );

const budgetSchema = z
  .coerce.number({ error: 'Budget must be a number' })
  .refine((v) => Number.isFinite(v), 'Budget must be a valid number')
  .refine((v) => v >= 0, 'Budget cannot be negative');

export const createProjectSchema = z
  .object({
    name: z
      .string({ error: 'Project name is required' })
      .trim()
      .min(2, 'Project name must be at least 2 characters')
      .max(120, 'Project name cannot exceed 120 characters'),
    code: codeSchema.optional().or(z.literal('')),
    clientName: z
      .string({ error: 'Client name is required' })
      .trim()
      .min(2, 'Client name must be at least 2 characters')
      .max(120, 'Client name cannot exceed 120 characters'),
    description: z
      .string()
      .trim()
      .max(1000, 'Description cannot exceed 1000 characters')
      .optional()
      .or(z.literal('')),
    startDate: dateStringSchema,
    endDate: dateStringSchema,
    budget: budgetSchema,
    status: z
      .enum(PROJECT_STATUSES, {
        error: 'Status must be Planning, Ongoing, On Hold, or Completed',
      })
      .optional(),
  })
  .refine((data) => new Date(data.endDate) > new Date(data.startDate), {
    message: 'End date must be after start date',
    path: ['endDate'],
  });

export const updateProjectSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Project name must be at least 2 characters')
      .max(120, 'Project name cannot exceed 120 characters')
      .optional(),
    code: codeSchema.optional(),
    clientName: z
      .string()
      .trim()
      .min(2, 'Client name must be at least 2 characters')
      .max(120, 'Client name cannot exceed 120 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(1000, 'Description cannot exceed 1000 characters')
      .optional(),
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    budget: budgetSchema.optional(),
    status: z
      .enum(PROJECT_STATUSES, {
        error: 'Status must be Planning, Ongoing, On Hold, or Completed',
      })
      .optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    'Please provide at least one field to update'
  );

export const createSiteSchema = z.object({
  projectId: z
    .string({ error: 'Project ID is required' })
    .trim()
    .min(1, 'Project ID is required'),
  name: z
    .string({ error: 'Site name is required' })
    .trim()
    .min(2, 'Site name must be at least 2 characters')
    .max(120, 'Site name cannot exceed 120 characters'),
  code: codeSchema.optional().or(z.literal('')),
  address: z
    .string({ error: 'Site address is required' })
    .trim()
    .min(3, 'Site address must be at least 3 characters')
    .max(300, 'Site address cannot exceed 300 characters'),
  latitude: latitudeSchema,
  longitude: longitudeSchema,
  attendanceRadiusMeters: radiusSchema.optional().default(100),
  assignedManagerId: z
    .string({ error: 'Assigned Site Manager is required' })
    .trim()
    .min(1, 'Assigned Site Manager is required'),
});

export const updateSiteSchema = z
  .object({
    projectId: z.string().trim().min(1, 'Project ID cannot be empty').optional(),
    name: z
      .string()
      .trim()
      .min(2, 'Site name must be at least 2 characters')
      .max(120, 'Site name cannot exceed 120 characters')
      .optional(),
    code: codeSchema.optional(),
    address: z
      .string()
      .trim()
      .min(3, 'Site address must be at least 3 characters')
      .max(300, 'Site address cannot exceed 300 characters')
      .optional(),
    latitude: latitudeSchema.optional(),
    longitude: longitudeSchema.optional(),
    attendanceRadiusMeters: radiusSchema.optional(),
    assignedManagerId: z
      .string()
      .trim()
      .min(1, 'Assigned Site Manager cannot be empty')
      .optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    'Please provide at least one field to update'
  );

export const archiveSchema = z.object({
  isArchived: z.boolean({
    error: 'isArchived (true or false) is required',
  }),
});

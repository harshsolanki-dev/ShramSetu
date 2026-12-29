import { z } from 'zod';
import { CHECKLIST_ITEM_STATUSES } from '../models/safetyChecklist.model.js';
import {
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
} from '../models/safetyIncident.model.js';

const itemSchema = z.object({
  status: z.enum(CHECKLIST_ITEM_STATUSES, {
    error: 'Status must be compliant, non_compliant, or na',
  }),
  notes: z
    .string()
    .trim()
    .max(300, 'Notes cannot exceed 300 characters')
    .optional()
    .default(''),
});

export const saveChecklistSchema = z.object({
  siteId: z.string({ error: 'Site is required' }).trim().min(1, 'Site is required'),
  date: z
    .string({ error: 'Inspection date is required' })
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  items: z.object({
    helmet: itemSchema,
    safetyShoes: itemSchema,
    gloves: itemSchema,
    harness: itemSchema,
    clearWorkArea: itemSchema,
  }),
  overallNotes: z
    .string()
    .trim()
    .max(500, 'Overall notes cannot exceed 500 characters')
    .optional()
    .default(''),
});

export const createIncidentSchema = z.object({
  siteId: z.string({ error: 'Site is required' }).trim().min(1, 'Site is required'),
  incidentDate: z
    .string({ error: 'Incident date is required' })
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: 'Please provide a valid incident date',
    }),
  description: z
    .string({ error: 'Incident description is required' })
    .trim()
    .min(3, 'Description must be at least 3 characters')
    .max(1000, 'Description cannot exceed 1000 characters'),
  severity: z.enum(INCIDENT_SEVERITIES).optional().default('Medium'),
  correctiveAction: z
    .string()
    .trim()
    .max(1000, 'Corrective action cannot exceed 1000 characters')
    .optional()
    .default(''),
  assignedPerson: z
    .string()
    .trim()
    .max(120, 'Assigned person cannot exceed 120 characters')
    .optional()
    .default(''),
  status: z.enum(INCIDENT_STATUSES).optional().default('Open'),
});

export const updateIncidentSchema = z
  .object({
    incidentDate: z
      .string()
      .trim()
      .refine((val) => !Number.isNaN(Date.parse(val)), {
        message: 'Please provide a valid incident date',
      })
      .optional(),
    description: z
      .string()
      .trim()
      .min(3, 'Description must be at least 3 characters')
      .max(1000, 'Description cannot exceed 1000 characters')
      .optional(),
    severity: z.enum(INCIDENT_SEVERITIES).optional(),
    correctiveAction: z
      .string()
      .trim()
      .max(1000, 'Corrective action cannot exceed 1000 characters')
      .optional(),
    assignedPerson: z
      .string()
      .trim()
      .max(120, 'Assigned person cannot exceed 120 characters')
      .optional(),
    status: z.enum(INCIDENT_STATUSES).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

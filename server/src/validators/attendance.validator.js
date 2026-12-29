import { z } from 'zod';
import { ATTENDANCE_STATUSES } from '../models/attendance.model.js';

const timeHHmmSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be in 24-hour HH:mm format (e.g. 09:00)');

export const punchSchema = z.object({
  qrToken: z
    .string({ error: 'QR code token is required' })
    .trim()
    .min(1, 'QR code token is required'),
  latitude: z
    .coerce.number({ error: 'GPS latitude is required' })
    .refine((v) => Number.isFinite(v) && v >= -90 && v <= 90, 'Valid latitude (-90 to 90) is required'),
  longitude: z
    .coerce.number({ error: 'GPS longitude is required' })
    .refine((v) => Number.isFinite(v) && v >= -180 && v <= 180, 'Valid longitude (-180 to 180) is required'),
  accuracy: z
    .coerce.number({ error: 'GPS accuracy is required' })
    .refine((v) => Number.isFinite(v) && v >= 0, 'GPS accuracy must be a valid non-negative number'),
});

export const manualAttendanceSchema = z.object({
  workerId: z
    .string({ error: 'Worker ID is required' })
    .trim()
    .min(1, 'Worker ID is required'),
  date: z
    .string({ error: 'Date is required' })
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  status: z.enum(ATTENDANCE_STATUSES, {
    error: 'Status must be present, half_day, or absent',
  }),
  checkInTime: timeHHmmSchema.optional().or(z.literal('')).nullable(),
  checkOutTime: timeHHmmSchema.optional().or(z.literal('')).nullable(),
  reason: z
    .string({ error: 'Reason is required for manual attendance or correction' })
    .trim()
    .min(3, 'Reason must be at least 3 characters')
    .max(300, 'Reason cannot exceed 300 characters'),
});

export const updateAttendanceSettingsSchema = z
  .object({
    shiftStartTime: timeHHmmSchema.optional(),
    lateGraceMinutes: z
      .coerce.number()
      .int('Grace minutes must be a whole number')
      .min(0, 'Grace minutes cannot be negative')
      .max(180, 'Grace minutes cannot exceed 180')
      .optional(),
    halfDayHours: z
      .coerce.number()
      .min(0.5, 'Half-day hours must be at least 0.5')
      .max(12, 'Half-day hours cannot exceed 12')
      .optional(),
    fullDayHours: z
      .coerce.number()
      .min(1, 'Full-day hours must be at least 1')
      .max(24, 'Full-day hours cannot exceed 24')
      .optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    'Please provide at least one setting to update'
  );

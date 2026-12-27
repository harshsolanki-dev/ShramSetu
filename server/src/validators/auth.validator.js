import { z } from 'zod';

const passwordSchema = z
  .string({ error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters long')
  .max(72, 'Password cannot exceed 72 characters')
  .regex(/[A-Za-z]/, 'Password must include at least one letter')
  .regex(/[0-9]/, 'Password must include at least one number');

const optionalString = (max, message) =>
  z.string().trim().max(max, message).optional().or(z.literal(''));

const companyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[A-Z0-9][A-Z0-9_-]{2,29}$/,
    'Company code must be 3-30 characters (letters, numbers, hyphens, or underscores)'
  );

export const registerSchema = z
  .object({
    companyName: z
      .string({ error: 'Company name is required' })
      .trim()
      .min(2, 'Company name must be at least 2 characters')
      .max(120, 'Company name cannot exceed 120 characters'),
    companyCode: companyCodeSchema.optional().or(z.literal('')),
    name: z
      .string({ error: 'Full name is required' })
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters'),
    email: z
      .string({ error: 'Email is required' })
      .trim()
      .toLowerCase()
      .pipe(z.email('Please provide a valid email address'))
      .refine((v) => v.length <= 160, 'Email cannot exceed 160 characters'),
    phone: optionalString(20, 'Phone number cannot exceed 20 characters'),
    password: passwordSchema,
  })
  .strict();

export const loginSchema = z.object({
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .toLowerCase()
    .pipe(z.email('Please provide a valid email address')),
  password: z
    .string({ error: 'Password is required' })
    .min(1, 'Password is required'),
  companyCode: companyCodeSchema.optional().or(z.literal('')),
});

export const createUserSchema = z.object({
  name: z
    .string({ error: 'Full name is required' })
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(100, 'Full name cannot exceed 100 characters'),
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .toLowerCase()
    .pipe(z.email('Please provide a valid email address'))
    .refine((v) => v.length <= 160, 'Email cannot exceed 160 characters'),
  phone: optionalString(20, 'Phone number cannot exceed 20 characters'),
  password: passwordSchema,
  role: z.enum(['site_manager', 'worker'], {
    error: 'Role must be either site_manager or worker',
  }),
});

export const resetPasswordSchema = z.object({
  newPassword: passwordSchema,
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean({
    error: 'isActive (true or false) is required',
  }),
});

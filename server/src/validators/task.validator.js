import { z } from 'zod';
import { TASK_PRIORITIES, TASK_STATUSES } from '../models/task.model.js';

const dateStringSchema = z
  .string({ error: 'Date is required' })
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Please provide a valid date',
  });

export const createTaskSchema = z
  .object({
    title: z
      .string({ error: 'Task title is required' })
      .trim()
      .min(2, 'Task title must be at least 2 characters')
      .max(150, 'Task title cannot exceed 150 characters'),
    description: z
      .string()
      .trim()
      .max(2000, 'Description cannot exceed 2000 characters')
      .optional()
      .default(''),
    siteId: z
      .string({ error: 'Site is required' })
      .trim()
      .min(1, 'Site is required'),
    assignedWorkerIds: z
      .array(z.string().trim().min(1))
      .optional()
      .default([]),
    priority: z.enum(TASK_PRIORITIES).optional().default('Medium'),
    startDate: dateStringSchema,
    deadline: dateStringSchema,
    status: z.enum(TASK_STATUSES).optional(),
  })
  .refine((data) => new Date(data.deadline) >= new Date(data.startDate), {
    message: 'Deadline cannot be before start date',
    path: ['deadline'],
  });

export const updateTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Task title must be at least 2 characters')
      .max(150, 'Task title cannot exceed 150 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(2000, 'Description cannot exceed 2000 characters')
      .optional(),
    siteId: z.string().trim().min(1).optional(),
    assignedWorkerIds: z.array(z.string().trim().min(1)).optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    startDate: dateStringSchema.optional(),
    deadline: dateStringSchema.optional(),
    status: z.enum(TASK_STATUSES).optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.deadline) {
        return new Date(data.deadline) >= new Date(data.startDate);
      }
      return true;
    },
    {
      message: 'Deadline cannot be before start date',
      path: ['deadline'],
    }
  );

export const updateTaskStatusSchema = z.object({
  status: z.enum(TASK_STATUSES, {
    error: 'Status must be Pending, Assigned, In Progress, or Completed',
  }),
});

export const reopenTaskSchema = z.object({
  reason: z
    .string({ error: 'Reason is required to reopen a completed task' })
    .trim()
    .min(3, 'Reason must be at least 3 characters')
    .max(300, 'Reason cannot exceed 300 characters'),
  targetStatus: z
    .enum(['Pending', 'Assigned', 'In Progress'])
    .optional(),
});

import { z } from 'zod';

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidCalendarDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export const prioritySchema = z.enum(['low', 'medium', 'high'], {
  errorMap: () => ({ message: 'Priority must be low, medium, or high' }),
});

export const statusSchema = z.enum(['todo', 'in_progress', 'done'], {
  errorMap: () => ({ message: 'Status must be todo, in_progress, or done' }),
});

export const dateStringSchema = z
  .string({ invalid_type_error: 'Deadline must be a date string in YYYY-MM-DD format' })
  .regex(ISO_DATE_RE, 'Deadline must use YYYY-MM-DD format')
  .refine(isValidCalendarDate, 'Deadline must be a valid calendar date');

export const titleSchema = z
  .string({ required_error: 'Title is required', invalid_type_error: 'Title must be a string' })
  .trim()
  .min(1, 'Title is required')
  .max(120, 'Title must be 120 characters or fewer');

export const descriptionSchema = z
  .string({ invalid_type_error: 'Description must be a string' })
  .max(1000, 'Description must be 1000 characters or fewer')
  .transform((value) => {
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  });

export const taskIdSchema = z
  .string({ required_error: 'Task ID is required' })
  .uuid('Invalid task ID');

export const createTaskSchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema.nullable().optional(),
    priority: prioritySchema.optional().default('medium'),
    status: statusSchema.optional().default('todo'),
    deadline: dateStringSchema.nullable().optional(),
  })
  .strict()
  .transform((data) => ({
    title: data.title,
    description: data.description ?? null,
    priority: data.priority,
    status: data.status,
    deadline: data.deadline ?? null,
  }));

export const updateTaskSchema = z
  .object({
    title: titleSchema.optional(),
    description: descriptionSchema.nullable().optional(),
    priority: prioritySchema.optional(),
    status: statusSchema.optional(),
    deadline: dateStringSchema.nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const listTasksQuerySchema = z
  .object({
    status: statusSchema.optional(),
    priority: prioritySchema.optional(),
    q: z.string().trim().max(120, 'Search query must be 120 characters or fewer').optional(),
  })
  .strict();

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;

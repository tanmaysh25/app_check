import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from '@/lib/validation/auth';
import {
  createTaskSchema,
  isValidCalendarDate,
  listTasksQuerySchema,
  taskIdSchema,
  updateTaskSchema,
} from '@/lib/validation/tasks';
import { formatDeadline, isTaskOverdue } from '@/lib/tasks/date';
import { computeTaskCounts, sortTasks } from '@/lib/tasks/sort';
import { escapeIlikePattern, formatZodFieldErrors, isJsonContentType } from '@/lib/api/http';
import type { Task } from '@/types/task';

describe('createTaskSchema', () => {
  it('accepts valid task with all fields', () => {
    const result = createTaskSchema.safeParse({
      title: '  Ship v1  ',
      description: 'Finish migration and verify RLS',
      priority: 'high',
      status: 'in_progress',
      deadline: '2026-12-31',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        title: 'Ship v1',
        description: 'Finish migration and verify RLS',
        priority: 'high',
        status: 'in_progress',
        deadline: '2026-12-31',
      });
    }
  });

  it('applies defaults when only title is provided', () => {
    const result = createTaskSchema.safeParse({ title: 'Title only' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        title: 'Title only',
        description: null,
        priority: 'medium',
        status: 'todo',
        deadline: null,
      });
    }
  });

  it('rejects empty and whitespace-only titles', () => {
    expect(createTaskSchema.safeParse({ title: '' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: '    ' }).success).toBe(false);
  });

  it('accepts 120-char title and rejects 121-char title', () => {
    expect(createTaskSchema.safeParse({ title: 'a'.repeat(120) }).success).toBe(true);
    expect(createTaskSchema.safeParse({ title: 'a'.repeat(121) }).success).toBe(false);
  });

  it('accepts 1000-char description and rejects 1001-char description', () => {
    expect(
      createTaskSchema.safeParse({ title: 'Valid', description: 'b'.repeat(1000) }).success,
    ).toBe(true);
    expect(
      createTaskSchema.safeParse({ title: 'Valid', description: 'b'.repeat(1001) }).success,
    ).toBe(false);
  });

  it('rejects invalid priority, status, and calendar dates including 2026-02-30', () => {
    expect(createTaskSchema.safeParse({ title: 'Valid', priority: 'urgent' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Valid', status: 'archived' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Valid', deadline: '2026-02-30' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Valid', deadline: '2025-02-29' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Valid', deadline: '2026-13-01' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Valid', deadline: '31-12-2026' }).success).toBe(false);
    expect(isValidCalendarDate('2024-02-29')).toBe(true);
    expect(isValidCalendarDate('2026-02-30')).toBe(false);
  });

  it('rejects unknown fields including user_id, id, and timestamps', () => {
    const result = createTaskSchema.safeParse({
      title: 'Spoof attempt',
      user_id: '00000000-0000-4000-8000-000000000001',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(formatZodFieldErrors(result.error)).toHaveProperty('user_id');
    }

    expect(
      createTaskSchema.safeParse({
        title: 'With id',
        id: '00000000-0000-4000-8000-000000000001',
      }).success,
    ).toBe(false);
    expect(
      createTaskSchema.safeParse({
        title: 'With timestamps',
        created_at: '2026-01-01T00:00:00Z',
      }).success,
    ).toBe(false);
    expect(
      createTaskSchema.safeParse({
        title: 'With updated_at',
        updated_at: '2026-01-01T00:00:00Z',
      }).success,
    ).toBe(false);
  });

  it('normalizes blank description to null', () => {
    const result = createTaskSchema.safeParse({ title: 'Task', description: '   ' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.description).toBeNull();
    }
  });
});

describe('updateTaskSchema', () => {
  it('rejects empty PATCH object', () => {
    expect(updateTaskSchema.safeParse({}).success).toBe(false);
  });

  it('allows status-only, priority-only, and clearing deadline', () => {
    expect(updateTaskSchema.safeParse({ status: 'done' }).success).toBe(true);
    expect(updateTaskSchema.safeParse({ priority: 'low' }).success).toBe(true);
    expect(updateTaskSchema.safeParse({ deadline: null }).success).toBe(true);
  });

  it('rejects spoofed user_id and unknown fields', () => {
    expect(
      updateTaskSchema.safeParse({
        title: 'Updated',
        user_id: '00000000-0000-4000-8000-000000000001',
      }).success,
    ).toBe(false);
    expect(updateTaskSchema.safeParse({ extra: true }).success).toBe(false);
  });
});

describe('listTasksQuerySchema and taskIdSchema', () => {
  it('validates allowed query filters strictly', () => {
    expect(listTasksQuerySchema.safeParse({}).success).toBe(true);
    expect(
      listTasksQuerySchema.safeParse({ status: 'todo', priority: 'high', q: 'report' }).success,
    ).toBe(true);
    expect(listTasksQuerySchema.safeParse({ status: 'invalid' }).success).toBe(false);
    expect(listTasksQuerySchema.safeParse({ unknown: '1' }).success).toBe(false);
  });

  it('validates UUID task IDs', () => {
    expect(taskIdSchema.safeParse('123e4567-e89b-12d3-a456-426614174000').success).toBe(true);
    expect(taskIdSchema.safeParse('not-a-uuid').success).toBe(false);
  });
});

describe('auth schemas', () => {
  it('validates registration fields', () => {
    expect(
      registerSchema.safeParse({
        fullName: 'Alice Example',
        email: 'alice@example.com',
        password: 'password123',
        confirmPassword: 'password123',
      }).success,
    ).toBe(true);

    expect(
      registerSchema.safeParse({
        fullName: 'Alice',
        email: 'not-an-email',
        password: 'password123',
        confirmPassword: 'password123',
      }).success,
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        fullName: 'Alice',
        email: 'alice@example.com',
        password: 'short',
        confirmPassword: 'short',
      }).success,
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        fullName: 'Alice',
        email: 'alice@example.com',
        password: 'password123',
        confirmPassword: 'password456',
      }).success,
    ).toBe(false);
  });

  it('validates login fields', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'secret' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'bad', password: 'secret' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });
});

describe('date, overdue, sort, and counts helpers', () => {
  const makeTask = (overrides: Partial<Task>): Task => ({
    id: overrides.id ?? '123e4567-e89b-12d3-a456-426614174000',
    user_id: overrides.user_id ?? '123e4567-e89b-12d3-a456-426614174001',
    title: overrides.title ?? 'Task',
    description: overrides.description ?? null,
    priority: overrides.priority ?? 'medium',
    status: overrides.status ?? 'todo',
    deadline: overrides.deadline ?? null,
    created_at: overrides.created_at ?? '2026-12-29T10:00:00.000Z',
    updated_at: overrides.updated_at ?? '2026-12-29T10:00:00.000Z',
  });

  it('marks only open tasks with deadline before today as overdue', () => {
    const today = '2026-12-29';
    expect(isTaskOverdue('2026-12-28', 'todo', today)).toBe(true);
    expect(isTaskOverdue('2026-12-28', 'in_progress', today)).toBe(true);
    expect(isTaskOverdue('2026-12-28', 'done', today)).toBe(false);
    expect(isTaskOverdue('2026-12-29', 'todo', today)).toBe(false);
    expect(isTaskOverdue('2026-12-30', 'todo', today)).toBe(false);
    expect(isTaskOverdue(null, 'todo', today)).toBe(false);
  });

  it('formats deadlines without timezone drift', () => {
    expect(formatDeadline('2026-12-29')).toBe('Dec 29, 2026');
    expect(formatDeadline('2026-01-05')).toBe('Jan 5, 2026');
    expect(formatDeadline(null)).toBe('—');
  });

  it('sorts open before done, nearest deadline (none last), higher priority first', () => {
    const tasks = [
      makeTask({ id: 'done-early', status: 'done', deadline: '2026-12-01', priority: 'high' }),
      makeTask({ id: 'open-no-deadline-low', status: 'todo', deadline: null, priority: 'low' }),
      makeTask({ id: 'open-no-deadline-high', status: 'todo', deadline: null, priority: 'high' }),
      makeTask({ id: 'open-later', status: 'in_progress', deadline: '2026-12-31', priority: 'low' }),
      makeTask({ id: 'open-soon-med', status: 'todo', deadline: '2026-12-28', priority: 'medium' }),
      makeTask({ id: 'open-soon-high', status: 'todo', deadline: '2026-12-28', priority: 'high' }),
    ];

    expect(sortTasks(tasks).map((t) => t.id)).toEqual([
      'open-soon-high',
      'open-soon-med',
      'open-later',
      'open-no-deadline-high',
      'open-no-deadline-low',
      'done-early',
    ]);
  });

  it('computes total, open, done, and overdue counts', () => {
    const tasks = [
      makeTask({ status: 'todo', deadline: '2026-12-28' }),
      makeTask({ status: 'in_progress', deadline: '2026-12-29' }),
      makeTask({ status: 'done', deadline: '2026-12-20' }),
    ];

    expect(computeTaskCounts(tasks, '2026-12-29')).toEqual({
      total: 3,
      open: 2,
      done: 1,
      overdue: 1,
    });
  });
});

describe('HTTP helpers', () => {
  it('detects JSON content-type properly', () => {
    expect(isJsonContentType(new Request('http://localhost', { headers: { 'content-type': 'application/json' } }))).toBe(true);
    expect(isJsonContentType(new Request('http://localhost', { headers: { 'content-type': 'application/json; charset=utf-8' } }))).toBe(true);
    expect(isJsonContentType(new Request('http://localhost', { headers: { 'content-type': 'text/plain' } }))).toBe(false);
    expect(isJsonContentType(new Request('http://localhost'))).toBe(false);
  });

  it('escapes SQL ILIKE wildcard characters', () => {
    expect(escapeIlikePattern('100%_done\\now')).toBe('100\\%\\_done\\\\now');
  });
});

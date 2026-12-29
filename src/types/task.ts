import type { Database, TaskPriority, TaskStatus } from './database';

export type { TaskPriority, TaskStatus };

export type Task = Database['public']['Tables']['tasks']['Row'];
export type UserProfile = Database['public']['Tables']['users']['Row'];

export interface ApiErrorBody {
  code: string;
  message: string;
  fieldErrors: Record<string, string[]>;
}

export interface TaskCounts {
  total: number;
  open: number;
  done: number;
  overdue: number;
}

export const TASK_PRIORITIES: readonly TaskPriority[] = ['low', 'medium', 'high'] as const;
export const TASK_STATUSES: readonly TaskStatus[] = ['todo', 'in_progress', 'done'] as const;

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  done: 'Done',
};

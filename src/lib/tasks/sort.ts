import type { Task, TaskCounts, TaskPriority } from '@/types/task';
import { getLocalDateString, isTaskOverdue } from './date';

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

/**
 * Default sort order:
 * 1. Open tasks (todo, in_progress) before done
 * 2. Nearest deadline first (tasks without a deadline last)
 * 3. Higher priority first (high -> medium -> low)
 * 4. Tie-breaker: newest created_at first, then title ascending
 */
export function sortTasks(tasks: readonly Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const aDone = a.status === 'done' ? 1 : 0;
    const bDone = b.status === 'done' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    if (a.deadline && b.deadline) {
      if (a.deadline !== b.deadline) {
        return a.deadline < b.deadline ? -1 : 1;
      }
    } else if (a.deadline && !b.deadline) {
      return -1;
    } else if (!a.deadline && b.deadline) {
      return 1;
    }

    const priorityDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (priorityDiff !== 0) return priorityDiff;

    if (a.created_at !== b.created_at) {
      return a.created_at > b.created_at ? -1 : 1;
    }

    return a.title.localeCompare(b.title);
  });
}

export function computeTaskCounts(
  tasks: readonly Task[],
  todayLocal: string = getLocalDateString(),
): TaskCounts {
  let open = 0;
  let done = 0;
  let overdue = 0;

  for (const task of tasks) {
    if (task.status === 'done') {
      done += 1;
    } else {
      open += 1;
      if (isTaskOverdue(task.deadline, task.status, todayLocal)) {
        overdue += 1;
      }
    }
  }

  return {
    total: tasks.length,
    open,
    done,
    overdue,
  };
}

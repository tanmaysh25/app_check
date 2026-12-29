import type { TaskStatus } from '@/types/task';

/**
 * Formats a Date object as YYYY-MM-DD in the caller's local timezone.
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Determines whether a task deadline is overdue relative to the user's local date.
 * Tasks without a deadline or already marked "done" are never overdue.
 * Uses YYYY-MM-DD lexicographical comparison to avoid UTC timezone drift.
 */
export function isTaskOverdue(
  deadline: string | null,
  status: TaskStatus,
  todayLocal: string = getLocalDateString(),
): boolean {
  if (!deadline || status === 'done') {
    return false;
  }
  return deadline < todayLocal;
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Formats YYYY-MM-DD as a compact readable date (e.g. "Dec 29, 2026")
 * without timezone shifting.
 */
export function formatDeadline(deadline: string | null): string {
  if (!deadline) return '—';
  const parts = deadline.split('-');
  if (parts.length !== 3) return deadline;

  const year = Number(parts[0]);
  const monthIndex = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthName = MONTH_NAMES[monthIndex];

  if (!Number.isInteger(year) || !monthName || !Number.isInteger(day)) {
    return deadline;
  }

  return `${monthName} ${day}, ${year}`;
}

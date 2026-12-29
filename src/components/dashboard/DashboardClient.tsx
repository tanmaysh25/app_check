'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionIcon,
  Button,
  NativeSelect,
  Skeleton,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { formatDeadline, getLocalDateString, isTaskOverdue } from '@/lib/tasks/date';
import { computeTaskCounts, sortTasks } from '@/lib/tasks/sort';
import {
  PRIORITY_LABELS,
  type ApiErrorBody,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '@/types/task';
import { DeleteTaskModal } from './DeleteTaskModal';
import { TaskModal } from './TaskModal';

interface DashboardClientProps {
  userName: string;
  initialTasks: Task[];
  initialError: string | null;
}

export function DashboardClient({
  userName,
  initialTasks,
  initialError,
}: DashboardClientProps) {
  const [allTasks, setAllTasks] = useState<Task[]>(initialTasks);
  const [filteredTasks, setFilteredTasks] = useState<Task[]>(initialTasks);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(initialError);

  const [searchInput, setSearchInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState<Task | null>(null);

  const [pendingStatusIds, setPendingStatusIds] = useState<Record<string, boolean>>({});
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const filterAbortRef = useRef<AbortController | null>(null);
  const isFirstFilterRunRef = useRef(true);

  const todayLocal = useMemo(() => getLocalDateString(), []);
  const counts = useMemo(
    () => computeTaskCounts(allTasks, todayLocal),
    [allTasks, todayLocal],
  );

  const hasActiveFilters =
    debouncedQuery.trim().length > 0 || statusFilter !== 'all' || priorityFilter !== 'all';

  const redirectToLogin = useCallback(() => {
    setAllTasks([]);
    setFilteredTasks([]);
    window.location.replace('/login');
  }, []);

  // Guard against browser bfcache restoring protected task data on Back button after logout.
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setAllTasks([]);
        setFilteredTasks([]);
        window.location.reload();
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  // Debounce search query input to avoid firing a request on every keystroke.
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedQuery) return;
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchInput, debouncedQuery]);

  const fetchTasks = useCallback(
    async (
      options: {
        q?: string;
        status?: 'all' | TaskStatus;
        priority?: 'all' | TaskPriority;
        updateAll?: boolean;
      } = {},
    ) => {
      filterAbortRef.current?.abort();
      const controller = new AbortController();
      filterAbortRef.current = controller;

      setIsLoading(true);
      setLoadError(null);

      try {
        const params = new URLSearchParams();
        const qVal = (options.q ?? '').trim();
        const statusVal = options.status ?? 'all';
        const priorityVal = options.priority ?? 'all';

        if (qVal.length > 0) params.set('q', qVal);
        if (statusVal !== 'all') params.set('status', statusVal);
        if (priorityVal !== 'all') params.set('priority', priorityVal);

        const queryString = params.toString();
        const url = queryString ? `/api/tasks?${queryString}` : '/api/tasks';

        const response = await fetch(url, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });

        if (response.status === 401) {
          redirectToLogin();
          return;
        }

        if (!response.ok) {
          const errorBody = (await response.json().catch(() => null)) as ApiErrorBody | null;
          setLoadError(errorBody?.message ?? 'Failed to load tasks. Please try again.');
          return;
        }

        const data = (await response.json()) as { tasks: Task[] };
        const sorted = sortTasks(data.tasks);
        setFilteredTasks(sorted);
        if (options.updateAll || (!qVal && statusVal === 'all' && priorityVal === 'all')) {
          setAllTasks(sorted);
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setLoadError('Network error while loading tasks. Please try again.');
      } finally {
        if (filterAbortRef.current === controller) {
          setIsLoading(false);
        }
      }
    },
    [redirectToLogin],
  );

  // Re-fetch from /api/tasks whenever filters change (skipping initial SSR load).
  useEffect(() => {
    if (isFirstFilterRunRef.current) {
      isFirstFilterRunRef.current = false;
      return;
    }

    if (!hasActiveFilters) {
      filterAbortRef.current?.abort();
      setFilteredTasks(sortTasks(allTasks));
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    void fetchTasks({
      q: debouncedQuery,
      status: statusFilter,
      priority: priorityFilter,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQuery, statusFilter, priorityFilter]);

  const matchesCurrentFilters = useCallback(
    (task: Task): boolean => {
      if (statusFilter !== 'all' && task.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
      const needle = debouncedQuery.trim().toLowerCase();
      if (needle.length > 0 && !task.title.toLowerCase().includes(needle)) return false;
      return true;
    },
    [debouncedQuery, statusFilter, priorityFilter],
  );

  const handleSaved = useCallback(
    (savedTask: Task, mode: 'create' | 'edit') => {
      setAllTasks((prev) => {
        const next =
          mode === 'create'
            ? [...prev, savedTask]
            : prev.map((item) => (item.id === savedTask.id ? savedTask : item));
        return sortTasks(next);
      });

      setFilteredTasks((prev) => {
        const withoutTask = prev.filter((item) => item.id !== savedTask.id);
        if (matchesCurrentFilters(savedTask)) {
          return sortTasks([...withoutTask, savedTask]);
        }
        return sortTasks(withoutTask);
      });
    },
    [matchesCurrentFilters],
  );

  const handleDeleted = useCallback((taskId: string) => {
    setAllTasks((prev) => prev.filter((item) => item.id !== taskId));
    setFilteredTasks((prev) => prev.filter((item) => item.id !== taskId));
  }, []);

  const handleInlineStatusChange = useCallback(
    async (task: Task, nextStatus: TaskStatus) => {
      if (task.status === nextStatus || pendingStatusIds[task.id]) return;

      const previousAll = allTasks;
      const previousFiltered = filteredTasks;
      const optimisticTask: Task = { ...task, status: nextStatus };

      setPendingStatusIds((prev) => ({ ...prev, [task.id]: true }));
      setAllTasks((prev) =>
        sortTasks(prev.map((item) => (item.id === task.id ? optimisticTask : item))),
      );
      setFilteredTasks((prev) => {
        const next = prev
          .map((item) => (item.id === task.id ? optimisticTask : item))
          .filter((item) => matchesCurrentFilters(item));
        return sortTasks(next);
      });

      try {
        const response = await fetch(`/api/tasks/${task.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        });

        if (response.status === 401) {
          redirectToLogin();
          return;
        }

        if (!response.ok) {
          // Roll back optimistic update on failure.
          setAllTasks(previousAll);
          setFilteredTasks(previousFiltered);
          const errorBody = (await response.json().catch(() => null)) as ApiErrorBody | null;
          notifications.show({
            title: 'Status update failed',
            message: errorBody?.message ?? 'Could not update task status. Reverted.',
            color: 'red',
          });
          return;
        }

        const data = (await response.json()) as { task: Task };
        handleSaved(data.task, 'edit');
        notifications.show({
          title: 'Status updated',
          message: 'Task status saved.',
          color: 'accent',
        });
      } catch {
        setAllTasks(previousAll);
        setFilteredTasks(previousFiltered);
        notifications.show({
          title: 'Status update failed',
          message: 'Network error. Task status reverted.',
          color: 'red',
        });
      } finally {
        setPendingStatusIds((prev) => {
          const next = { ...prev };
          delete next[task.id];
          return next;
        });
      }
    },
    [allTasks, filteredTasks, handleSaved, matchesCurrentFilters, pendingStatusIds, redirectToLogin],
  );

  const handleClearFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setStatusFilter('all');
    setPriorityFilter('all');
  };

  const handleOpenCreate = () => {
    setModalMode('create');
    setEditingTask(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (task: Task) => {
    setModalMode('edit');
    setEditingTask(task);
    setModalOpen(true);
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        notifications.show({
          title: 'Sign out failed',
          message: 'Could not end your session. Please try again.',
          color: 'red',
        });
        setIsLoggingOut(false);
        return;
      }
      redirectToLogin();
    } catch {
      notifications.show({
        title: 'Sign out failed',
        message: 'Network error. Please try again.',
        color: 'red',
      });
      setIsLoggingOut(false);
    }
  };

  const displayedTasks = hasActiveFilters ? filteredTasks : sortTasks(allTasks);

  return (
    <div className="tf-page">
      <header className="tf-header">
        <div className="tf-container tf-header-inner">
          <span className="tf-brand">TaskFlow</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <Text size="sm" c="dimmed" className="tf-user-name" title={userName}>
              {userName}
            </Text>
            <Button
              type="button"
              variant="default"
              size="xs"
              loading={isLoggingOut}
              disabled={isLoggingOut}
              onClick={handleLogout}
            >
              Log out
            </Button>
          </div>
        </div>
      </header>

      <main className="tf-main">
        <div className="tf-container">
          <Stack gap="lg">
            {/* Quiet single line of counts */}
            <div className="tf-counts tabular-nums" aria-label="Task summary">
              <span>
                <strong>{counts.total}</strong> total
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong>{counts.open}</strong> open
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong>{counts.done}</strong> done
              </span>
              <span aria-hidden="true">·</span>
              <span className={counts.overdue > 0 ? 'tf-overdue-count' : undefined}>
                <strong>{counts.overdue}</strong> overdue
              </span>
            </div>

            {/* Search, filters, and primary action */}
            <div className="tf-toolbar">
              <TextInput
                className="tf-toolbar-search"
                aria-label="Search tasks"
                placeholder="Search tasks by title"
                leftSection={<Search size={15} color="#737373" aria-hidden="true" />}
                value={searchInput}
                onChange={(event) => setSearchInput(event.currentTarget.value)}
                size="sm"
              />

              <NativeSelect
                className="tf-toolbar-filter"
                aria-label="Filter by status"
                size="sm"
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.currentTarget.value as 'all' | TaskStatus)
                }
                data={[
                  { value: 'all', label: 'All statuses' },
                  { value: 'todo', label: 'To do' },
                  { value: 'in_progress', label: 'In progress' },
                  { value: 'done', label: 'Done' },
                ]}
              />

              <NativeSelect
                className="tf-toolbar-filter"
                aria-label="Filter by priority"
                size="sm"
                value={priorityFilter}
                onChange={(event) =>
                  setPriorityFilter(event.currentTarget.value as 'all' | TaskPriority)
                }
                data={[
                  { value: 'all', label: 'All priorities' },
                  { value: 'high', label: 'High' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'low', label: 'Low' },
                ]}
              />

              <div className="tf-toolbar-action">
                <Button
                  type="button"
                  size="sm"
                  leftSection={<Plus size={15} aria-hidden="true" />}
                  onClick={handleOpenCreate}
                >
                  New task
                </Button>
              </div>
            </div>

            {/* Main content states */}
            {loadError ? (
              <div className="tf-empty-box" role="alert">
                <Stack gap="sm" align="center">
                  <Text size="sm" fw={500} c="#991b1b">
                    {loadError}
                  </Text>
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={() =>
                      void fetchTasks({
                        q: debouncedQuery,
                        status: statusFilter,
                        priority: priorityFilter,
                        updateAll: !hasActiveFilters,
                      })
                    }
                  >
                    Retry
                  </Button>
                </Stack>
              </div>
            ) : isLoading ? (
              <div className="tf-table-wrapper" style={{ padding: '16px' }} aria-busy="true">
                <Stack gap="md">
                  <Skeleton height={44} radius="sm" />
                  <Skeleton height={44} radius="sm" />
                  <Skeleton height={44} radius="sm" />
                </Stack>
              </div>
            ) : allTasks.length === 0 && !hasActiveFilters ? (
              <div className="tf-empty-box">
                <Stack gap="sm" align="center">
                  <Text size="sm" fw={500} c="#111111">
                    No tasks yet
                  </Text>
                  <Text size="sm" c="dimmed">
                    Create your first task to start tracking work.
                  </Text>
                  <Button type="button" size="sm" mt={4} onClick={handleOpenCreate}>
                    New task
                  </Button>
                </Stack>
              </div>
            ) : displayedTasks.length === 0 ? (
              <div className="tf-empty-box">
                <Stack gap="sm" align="center">
                  <Text size="sm" fw={500} c="#111111">
                    No matching tasks
                  </Text>
                  <Text size="sm" c="dimmed">
                    Adjust your search or filters to see tasks.
                  </Text>
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    mt={4}
                    onClick={handleClearFilters}
                  >
                    Clear filters
                  </Button>
                </Stack>
              </div>
            ) : (
              <div className="tf-table-wrapper">
                <table className="tf-table" aria-label="Tasks">
                  <thead>
                    <tr>
                      <th scope="col" className="tf-col-task">
                        Task
                      </th>
                      <th scope="col" className="tf-col-priority">
                        Priority
                      </th>
                      <th scope="col" className="tf-col-status">
                        Status
                      </th>
                      <th scope="col" className="tf-col-deadline">
                        Deadline
                      </th>
                      <th scope="col" className="tf-col-actions">
                        <span
                          style={{
                            position: 'absolute',
                            width: 1,
                            height: 1,
                            padding: 0,
                            margin: -1,
                            overflow: 'hidden',
                            clip: 'rect(0, 0, 0, 0)',
                            whiteSpace: 'nowrap',
                            border: 0,
                          }}
                        >
                          Actions
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedTasks.map((task) => {
                      const overdue = isTaskOverdue(task.deadline, task.status, todayLocal);
                      const statusBusy = Boolean(pendingStatusIds[task.id]);

                      return (
                        <tr key={task.id} data-task-id={task.id}>
                          <td className="tf-col-task">
                            <div
                              className={
                                task.status === 'done'
                                  ? 'tf-task-title tf-task-title-done'
                                  : 'tf-task-title'
                              }
                            >
                              {task.title}
                            </div>
                            {task.description && (
                              <div className="tf-task-desc">{task.description}</div>
                            )}
                          </td>

                          <td className="tf-col-priority">
                            <div className="tf-cell-meta">
                              <span className="tf-mobile-label">Priority</span>
                              <span
                                className={`tf-priority-tag tf-priority-${task.priority}`}
                              >
                                {PRIORITY_LABELS[task.priority]}
                              </span>
                            </div>
                          </td>

                          <td className="tf-col-status">
                            <div className="tf-cell-meta">
                              <span className="tf-mobile-label">Status</span>
                              <NativeSelect
                                size="xs"
                                aria-label={`Status for ${task.title}`}
                                value={task.status}
                                disabled={statusBusy}
                                style={{ minWidth: '116px' }}
                                onChange={(event) =>
                                  void handleInlineStatusChange(
                                    task,
                                    event.currentTarget.value as TaskStatus,
                                  )
                                }
                                data={[
                                  { value: 'todo', label: 'To do' },
                                  { value: 'in_progress', label: 'In progress' },
                                  { value: 'done', label: 'Done' },
                                ]}
                              />
                            </div>
                          </td>

                          <td className="tf-col-deadline">
                            <div className="tf-cell-meta">
                              <span className="tf-mobile-label">Deadline</span>
                              <span
                                className={
                                  overdue
                                    ? 'tf-deadline tf-deadline-overdue tabular-nums'
                                    : 'tf-deadline tabular-nums'
                                }
                                data-overdue={overdue ? 'true' : 'false'}
                                title={overdue ? 'Overdue' : undefined}
                              >
                                {formatDeadline(task.deadline)}
                                {overdue && (
                                  <span className="tf-overdue-label">Overdue</span>
                                )}
                              </span>
                            </div>
                          </td>

                          <td className="tf-col-actions">
                            <div className="tf-actions-cell">
                              <ActionIcon
                                type="button"
                                variant="subtle"
                                color="gray"
                                size="sm"
                                aria-label={`Edit ${task.title}`}
                                onClick={() => handleOpenEdit(task)}
                              >
                                <Pencil size={15} aria-hidden="true" />
                              </ActionIcon>
                              <ActionIcon
                                type="button"
                                variant="subtle"
                                color="red"
                                size="sm"
                                aria-label={`Delete ${task.title}`}
                                onClick={() => setDeletingTask(task)}
                              >
                                <Trash2 size={15} aria-hidden="true" />
                              </ActionIcon>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Stack>
        </div>
      </main>

      <TaskModal
        opened={modalOpen}
        mode={modalMode}
        task={editingTask}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
        onUnauthorized={redirectToLogin}
      />

      <DeleteTaskModal
        task={deletingTask}
        onClose={() => setDeletingTask(null)}
        onDeleted={handleDeleted}
        onUnauthorized={redirectToLogin}
      />
    </div>
  );
}

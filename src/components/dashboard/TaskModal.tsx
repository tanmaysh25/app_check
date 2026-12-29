'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Button,
  Group,
  Modal,
  NativeSelect,
  Stack,
  TextInput,
  Textarea,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import type { ApiErrorBody, Task, TaskPriority, TaskStatus } from '@/types/task';
import { createTaskSchema, updateTaskSchema } from '@/lib/validation/tasks';

interface TaskModalProps {
  opened: boolean;
  mode: 'create' | 'edit';
  task: Task | null;
  onClose: () => void;
  onSaved: (task: Task, mode: 'create' | 'edit') => void;
  onUnauthorized: () => void;
}

interface TaskFormValues {
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  deadline: string;
}

function toPayload(values: TaskFormValues) {
  return {
    title: values.title,
    description: values.description.length > 0 ? values.description : null,
    priority: values.priority,
    status: values.status,
    deadline: values.deadline.trim().length > 0 ? values.deadline.trim() : null,
  };
}

function extractZodErrors(
  issues: ReadonlyArray<{ path: (string | number)[]; message: string }>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? '');
    if (key && !errors[key]) {
      errors[key] = issue.message;
    }
  }
  return errors;
}

export function TaskModal({
  opened,
  mode,
  task,
  onClose,
  onSaved,
  onUnauthorized,
}: TaskModalProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const form = useForm<TaskFormValues>({
    initialValues: {
      title: '',
      description: '',
      priority: 'medium',
      status: 'todo',
      deadline: '',
    },
    validate: (values) => {
      const payload = toPayload(values);
      const result =
        mode === 'create'
          ? createTaskSchema.safeParse(payload)
          : updateTaskSchema.safeParse(payload);
      if (result.success) return {};
      return extractZodErrors(result.error.issues);
    },
  });

  useEffect(() => {
    if (!opened) return;
    setFormError(null);
    setIsSubmitting(false);
    submitLockRef.current = false;

    if (mode === 'edit' && task) {
      form.setValues({
        title: task.title,
        description: task.description ?? '',
        priority: task.priority,
        status: task.status,
        deadline: task.deadline ?? '',
      });
    } else {
      form.setValues({
        title: '',
        description: '',
        priority: 'medium',
        status: 'todo',
        deadline: '',
      });
    }
    form.resetDirty();
    form.clearErrors();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, mode, task?.id]);

  const handleClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  const handleSubmit = form.onSubmit(async (values) => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    setFormError(null);

    try {
      const payload = toPayload(values);
      const isEdit = mode === 'edit' && task !== null;
      const endpoint = isEdit ? `/api/tasks/${task.id}` : '/api/tasks';
      const method = isEdit ? 'PATCH' : 'POST';

      const response = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as ApiErrorBody | null;
        if (errorBody?.fieldErrors) {
          const fieldErrors: Record<string, string> = {};
          for (const [key, messages] of Object.entries(errorBody.fieldErrors)) {
            if (messages[0]) {
              fieldErrors[key] = messages[0];
            }
          }
          if (Object.keys(fieldErrors).length > 0) {
            form.setErrors(fieldErrors);
          }
        }
        const message = errorBody?.message ?? 'Unable to save task. Please try again.';
        setFormError(message);
        notifications.show({
          title: isEdit ? 'Update failed' : 'Create failed',
          message,
          color: 'red',
        });
        return;
      }

      const data = (await response.json()) as { task: Task };
      onSaved(data.task, mode);
      notifications.show({
        title: isEdit ? 'Task updated' : 'Task created',
        message: isEdit ? 'Changes saved.' : 'Task added to your list.',
        color: 'accent',
      });
      onClose();
    } catch {
      const message = 'Network error. Please try again.';
      setFormError(message);
      notifications.show({
        title: mode === 'edit' ? 'Update failed' : 'Create failed',
        message,
        color: 'red',
      });
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  });

  return (
    <Modal
      opened={opened}
      onClose={handleClose}
      title={mode === 'edit' ? 'Edit task' : 'New task'}
      centered
      size="md"
      closeOnClickOutside={!isSubmitting}
      closeOnEscape={!isSubmitting}
      withCloseButton={!isSubmitting}
    >
      <form onSubmit={handleSubmit} noValidate>
        <Stack gap="md">
          {formError && (
            <div
              role="alert"
              style={{
                border: '1px solid #fecaca',
                backgroundColor: '#fef2f2',
                color: '#991b1b',
                borderRadius: '4px',
                padding: '10px 12px',
                fontSize: '0.8125rem',
              }}
            >
              {formError}
            </div>
          )}

          <TextInput
            label="Title"
            placeholder="Prepare Q1 roadmap"
            required
            disabled={isSubmitting}
            data-autofocus
            {...form.getInputProps('title')}
          />

          <Textarea
            label="Description"
            placeholder="Optional details (up to 1,000 characters)"
            minRows={3}
            maxRows={6}
            autosize
            disabled={isSubmitting}
            {...form.getInputProps('description')}
          />

          <Group grow align="flex-start" gap="sm">
            <NativeSelect
              label="Priority"
              disabled={isSubmitting}
              data={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
              ]}
              {...form.getInputProps('priority')}
            />

            <NativeSelect
              label="Status"
              disabled={isSubmitting}
              data={[
                { value: 'todo', label: 'To do' },
                { value: 'in_progress', label: 'In progress' },
                { value: 'done', label: 'Done' },
              ]}
              {...form.getInputProps('status')}
            />
          </Group>

          <Group align="flex-end" gap="sm" wrap="nowrap">
            <TextInput
              label="Deadline"
              type="date"
              disabled={isSubmitting}
              style={{ flex: 1, minWidth: 0 }}
              {...form.getInputProps('deadline')}
            />
            {form.values.deadline && (
              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={isSubmitting}
                onClick={() => form.setFieldValue('deadline', '')}
                style={{ flexShrink: 0 }}
              >
                Clear
              </Button>
            )}
          </Group>

          <Group justify="flex-end" gap="sm" mt={8}>
            <Button
              type="button"
              variant="default"
              disabled={isSubmitting}
              onClick={handleClose}
            >
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting} disabled={isSubmitting}>
              {mode === 'edit' ? 'Save changes' : 'Create task'}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

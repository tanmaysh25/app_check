'use client';

import { useRef, useState } from 'react';
import { Button, Group, Modal, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import type { ApiErrorBody, Task } from '@/types/task';

interface DeleteTaskModalProps {
  task: Task | null;
  onClose: () => void;
  onDeleted: (taskId: string) => void;
  onUnauthorized: () => void;
}

export function DeleteTaskModal({
  task,
  onClose,
  onDeleted,
  onUnauthorized,
}: DeleteTaskModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const lockRef = useRef(false);

  const handleClose = () => {
    if (isDeleting) return;
    setErrorMessage(null);
    onClose();
  };

  const handleConfirm = async () => {
    if (!task || lockRef.current) return;
    lockRef.current = true;
    setIsDeleting(true);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: 'DELETE',
      });

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as ApiErrorBody | null;
        const message = errorBody?.message ?? 'Unable to delete task. Please try again.';
        setErrorMessage(message);
        notifications.show({
          title: 'Delete failed',
          message,
          color: 'red',
        });
        return;
      }

      onDeleted(task.id);
      notifications.show({
        title: 'Task deleted',
        message: 'Task removed permanently.',
        color: 'accent',
      });
      onClose();
    } catch {
      const message = 'Network error. Please try again.';
      setErrorMessage(message);
      notifications.show({
        title: 'Delete failed',
        message,
        color: 'red',
      });
    } finally {
      lockRef.current = false;
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      opened={task !== null}
      onClose={handleClose}
      title="Delete task"
      centered
      size="sm"
      closeOnClickOutside={!isDeleting}
      closeOnEscape={!isDeleting}
      withCloseButton={!isDeleting}
    >
      <Stack gap="md">
        {errorMessage && (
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
            {errorMessage}
          </div>
        )}

        <Text size="sm" c="#404040" style={{ overflowWrap: 'anywhere' }}>
          Delete <strong>{task?.title}</strong>? This action cannot be undone.
        </Text>

        <Group justify="flex-end" gap="sm" mt={8}>
          <Button type="button" variant="default" disabled={isDeleting} onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="button"
            color="red"
            loading={isDeleting}
            disabled={isDeleting}
            onClick={handleConfirm}
          >
            Delete
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

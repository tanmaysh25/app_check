import Link from 'next/link';
import { Button, Stack, Text, Title } from '@mantine/core';

export default function NotFound() {
  return (
    <main className="tf-auth-shell">
      <div className="tf-auth-card">
        <Stack gap="md">
          <Text size="xs" c="dimmed" fw={500}>
            404
          </Text>
          <Title order={1}>Page not found</Title>
          <Text size="sm" c="dimmed">
            The page you requested does not exist.
          </Text>
          <Button component={Link} href="/" variant="default" size="sm">
            Go home
          </Button>
        </Stack>
      </div>
    </main>
  );
}

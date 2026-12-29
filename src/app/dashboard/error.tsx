'use client';

import { Button, Stack, Text, Title } from '@mantine/core';

interface DashboardErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function DashboardError({ reset }: DashboardErrorProps) {
  return (
    <div className="tf-page">
      <header className="tf-header">
        <div className="tf-container tf-header-inner">
          <span className="tf-brand">TaskFlow</span>
        </div>
      </header>
      <main className="tf-main">
        <div className="tf-container">
          <div className="tf-empty-box">
            <Stack gap="sm" align="center">
              <Title order={2}>Something went wrong</Title>
              <Text size="sm" c="dimmed">
                Unable to load your dashboard right now.
              </Text>
              <Button onClick={() => reset()} variant="default" size="sm" mt={8}>
                Try again
              </Button>
            </Stack>
          </div>
        </div>
      </main>
    </div>
  );
}

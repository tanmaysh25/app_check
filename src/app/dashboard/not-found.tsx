import Link from 'next/link';
import { Button, Stack, Text, Title } from '@mantine/core';

export default function DashboardNotFound() {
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
              <Title order={2}>Task view not found</Title>
              <Text size="sm" c="dimmed">
                The page you requested does not exist.
              </Text>
              <Button component={Link} href="/dashboard" variant="default" size="sm" mt={8}>
                Back to dashboard
              </Button>
            </Stack>
          </div>
        </div>
      </main>
    </div>
  );
}

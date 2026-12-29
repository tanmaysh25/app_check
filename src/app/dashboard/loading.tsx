import { Skeleton, Stack } from '@mantine/core';

export default function DashboardLoading() {
  return (
    <div className="tf-page">
      <header className="tf-header">
        <div className="tf-container tf-header-inner">
          <span className="tf-brand">TaskFlow</span>
          <Skeleton height={28} width={140} radius="sm" />
        </div>
      </header>
      <main className="tf-main">
        <div className="tf-container">
          <Stack gap="lg">
            <Skeleton height={18} width={240} radius="sm" />
            <div className="tf-toolbar">
              <Skeleton height={36} className="tf-toolbar-search" radius="sm" />
              <Skeleton height={36} className="tf-toolbar-filter" radius="sm" />
              <Skeleton height={36} className="tf-toolbar-filter" radius="sm" />
              <Skeleton height={36} width={108} radius="sm" />
            </div>
            <div className="tf-table-wrapper" style={{ padding: '16px' }}>
              <Stack gap="md">
                <Skeleton height={44} radius="sm" />
                <Skeleton height={44} radius="sm" />
                <Skeleton height={44} radius="sm" />
              </Stack>
            </div>
          </Stack>
        </div>
      </main>
    </div>
  );
}

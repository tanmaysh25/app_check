import { redirect } from 'next/navigation';
import { DashboardClient } from '@/components/dashboard/DashboardClient';
import { createSupabaseServerClient, getVerifiedIdentity } from '@/lib/supabase/server';
import { sortTasks } from '@/lib/tasks/sort';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient();
  const identity = await getVerifiedIdentity(supabase);

  if (!identity) {
    redirect('/login');
  }

  const [{ data: profile }, { data: tasks, error: tasksError }] = await Promise.all([
    supabase
      .from('users')
      .select('id, email, full_name')
      .eq('id', identity.userId)
      .maybeSingle(),
    supabase
      .from('tasks')
      .select('id, user_id, title, description, priority, status, deadline, created_at, updated_at')
      .eq('user_id', identity.userId),
  ]);

  const displayName =
    profile?.full_name || identity.email?.split('@')[0] || 'Account';

  return (
    <DashboardClient
      userName={displayName}
      initialTasks={tasksError ? [] : sortTasks(tasks ?? [])}
      initialError={tasksError ? 'Failed to load tasks. Please try again.' : null}
    />
  );
}

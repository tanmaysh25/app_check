import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/LoginForm';
import { createSupabaseServerClient, getVerifiedIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const supabase = await createSupabaseServerClient();
  const identity = await getVerifiedIdentity(supabase);

  if (identity) {
    redirect('/dashboard');
  }

  return <LoginForm />;
}

import { redirect } from 'next/navigation';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { createSupabaseServerClient, getVerifiedIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function RegisterPage() {
  const supabase = await createSupabaseServerClient();
  const identity = await getVerifiedIdentity(supabase);

  if (identity) {
    redirect('/dashboard');
  }

  return <RegisterForm />;
}

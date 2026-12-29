import { redirect } from 'next/navigation';
import { createSupabaseServerClient, getVerifiedIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const supabase = await createSupabaseServerClient();
  const identity = await getVerifiedIdentity(supabase);

  if (identity) {
    redirect('/dashboard');
  }

  redirect('/login');
}

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from '@/types/database';
import { getSupabaseEnv } from './env';

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const { url, publishableKey } = getSupabaseEnv();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component where setting cookies is disallowed;
          // middleware.ts handles session cookie refreshes.
        }
      },
    },
  });
}

export interface VerifiedIdentity {
  userId: string;
  email: string | null;
}

export async function getVerifiedIdentity(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
): Promise<VerifiedIdentity | null> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) {
    return null;
  }

  return {
    userId: data.claims.sub,
    email: typeof data.claims.email === 'string' ? data.claims.email : null,
  };
}

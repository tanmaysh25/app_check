import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from '@/types/database';
import { getSupabaseEnv } from './env';

export const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

function applyNoStore(response: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(NO_STORE_HEADERS)) {
    response.headers.set(key, value);
  }
  return response;
}

function copyCookies(source: NextResponse, target: NextResponse): NextResponse {
  source.cookies.getAll().forEach((cookie) => {
    target.cookies.set(cookie);
  });
  return target;
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let supabaseResponse = NextResponse.next({ request });

  const { url, publishableKey } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  // Always verify via getClaims() so the JWT is cryptographically checked and refreshed.
  const { data, error } = await supabase.auth.getClaims();
  const isAuthenticated = !error && Boolean(data?.claims?.sub);

  const { pathname } = request.nextUrl;
  const isAuthPage = pathname === '/login' || pathname === '/register';
  const isDashboardPage = pathname === '/dashboard' || pathname.startsWith('/dashboard/');
  const isApiRoute = pathname.startsWith('/api/');

  if (pathname === '/') {
    const target = isAuthenticated ? '/dashboard' : '/login';
    const redirectResponse = NextResponse.redirect(new URL(target, request.url));
    return applyNoStore(copyCookies(supabaseResponse, redirectResponse));
  }

  if (isDashboardPage) {
    if (!isAuthenticated) {
      const redirectResponse = NextResponse.redirect(new URL('/login', request.url));
      return applyNoStore(copyCookies(supabaseResponse, redirectResponse));
    }
    return applyNoStore(supabaseResponse);
  }

  if (isAuthPage) {
    if (isAuthenticated) {
      const redirectResponse = NextResponse.redirect(new URL('/dashboard', request.url));
      return applyNoStore(copyCookies(supabaseResponse, redirectResponse));
    }
    return applyNoStore(supabaseResponse);
  }

  if (isApiRoute) {
    return applyNoStore(supabaseResponse);
  }

  return supabaseResponse;
}

import { NextResponse, type NextRequest } from 'next/server';
import type { ZodError } from 'zod';
import type { ApiErrorBody } from '@/types/task';
import { NO_STORE_HEADERS } from '@/lib/supabase/middleware';

export function jsonResponse<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, {
    status,
    headers: NO_STORE_HEADERS,
  });
}

export function errorResponse(
  status: number,
  code: string,
  message: string,
  fieldErrors: Record<string, string[]> = {},
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    { code, message, fieldErrors },
    {
      status,
      headers: NO_STORE_HEADERS,
    },
  );
}

export function noContentResponse(): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: NO_STORE_HEADERS,
  });
}

export function formatZodFieldErrors(error: ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    if (issue.code === 'unrecognized_keys' && issue.keys.length > 0) {
      for (const unrecognizedKey of issue.keys) {
        const list = fieldErrors[unrecognizedKey] ?? [];
        list.push(`Unknown field "${unrecognizedKey}" is not allowed`);
        fieldErrors[unrecognizedKey] = list;
      }
      continue;
    }

    const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
    const list = fieldErrors[key] ?? [];
    list.push(issue.message);
    fieldErrors[key] = list;
  }

  return fieldErrors;
}

export function isJsonContentType(request: Request): boolean {
  const contentType = request.headers.get('content-type');
  if (!contentType) return false;
  const mediaType = contentType.split(';')[0]?.trim().toLowerCase();
  return mediaType === 'application/json';
}

function getExpectedOrigins(request: NextRequest): Set<string> {
  const origins = new Set<string>();

  if (process.env.APP_ORIGIN) {
    try {
      origins.add(new URL(process.env.APP_ORIGIN).origin);
    } catch {
      // Ignore invalid APP_ORIGIN override.
    }
  }

  try {
    origins.add(request.nextUrl.origin);
  } catch {
    // Ignore malformed request URL.
  }

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || request.headers.get('host')?.trim();
  if (host) {
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const proto = forwardedProto || request.nextUrl.protocol.replace(':', '') || 'http';
    origins.add(`${proto}://${host}`);
  }

  return origins;
}

/**
 * Rejects cross-origin state-changing requests.
 * - Rejects Sec-Fetch-Site: cross-site
 * - Rejects Origin: null or any Origin not matching the expected app origin
 * - If Origin is omitted, rejects a mismatched Referer origin
 */
export function isSameOriginRequest(request: NextRequest): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site')?.toLowerCase();
  if (secFetchSite === 'cross-site') {
    return false;
  }

  const expectedOrigins = getExpectedOrigins(request);
  const originHeader = request.headers.get('origin');

  if (originHeader !== null) {
    if (originHeader === 'null') return false;
    try {
      const origin = new URL(originHeader).origin;
      return expectedOrigins.has(origin);
    } catch {
      return false;
    }
  }

  const refererHeader = request.headers.get('referer');
  if (refererHeader !== null) {
    try {
      const refererOrigin = new URL(refererHeader).origin;
      return expectedOrigins.has(refererOrigin);
    } catch {
      return false;
    }
  }

  return true;
}

/**
 * Escapes SQL LIKE/ILIKE wildcards so user search text matches literally.
 */
export function escapeIlikePattern(input: string): string {
  return input.replace(/[\\%_]/g, '\\$&');
}

export async function parseJsonObject(
  request: Request,
): Promise<{ ok: true; data: unknown } | { ok: false }> {
  try {
    const raw = await request.text();
    if (!raw.trim()) {
      return { ok: false };
    }
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false };
    }
    return { ok: true, data: parsed };
  } catch {
    return { ok: false };
  }
}

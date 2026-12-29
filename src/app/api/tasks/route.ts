import type { NextRequest } from 'next/server';
import {
  errorResponse,
  escapeIlikePattern,
  formatZodFieldErrors,
  isJsonContentType,
  isSameOriginRequest,
  jsonResponse,
  parseJsonObject,
} from '@/lib/api/http';
import { createSupabaseServerClient, getVerifiedIdentity } from '@/lib/supabase/server';
import { sortTasks } from '@/lib/tasks/sort';
import { createTaskSchema, listTasksQuerySchema } from '@/lib/validation/tasks';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    const identity = await getVerifiedIdentity(supabase);
    if (!identity) {
      return errorResponse(401, 'UNAUTHORIZED', 'Authentication required');
    }

    const rawQuery: Record<string, string> = {};
    for (const [key, value] of request.nextUrl.searchParams.entries()) {
      if (key in rawQuery) {
        return errorResponse(400, 'VALIDATION_ERROR', 'Duplicate query parameter', {
          [key]: [`Duplicate parameter "${key}" is not allowed`],
        });
      }
      rawQuery[key] = value;
    }

    const parsedQuery = listTasksQuerySchema.safeParse(rawQuery);
    if (!parsedQuery.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        'Invalid query parameters',
        formatZodFieldErrors(parsedQuery.error),
      );
    }

    const { status, priority, q } = parsedQuery.data;

    let query = supabase
      .from('tasks')
      .select('id, user_id, title, description, priority, status, deadline, created_at, updated_at')
      .eq('user_id', identity.userId);

    if (status) {
      query = query.eq('status', status);
    }
    if (priority) {
      query = query.eq('priority', priority);
    }
    if (q && q.length > 0) {
      query = query.ilike('title', `%${escapeIlikePattern(q)}%`);
    }

    const { data, error } = await query;
    if (error) {
      console.error('GET /api/tasks failed:', error.code);
      return errorResponse(500, 'INTERNAL_ERROR', 'Failed to load tasks');
    }

    return jsonResponse({ tasks: sortTasks(data ?? []) }, 200);
  } catch (err) {
    console.error('GET /api/tasks unexpected error:', err);
    return errorResponse(500, 'INTERNAL_ERROR', 'An unexpected error occurred');
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!isSameOriginRequest(request)) {
      return errorResponse(403, 'FORBIDDEN', 'Cross-origin request rejected');
    }

    const supabase = await createSupabaseServerClient();
    const identity = await getVerifiedIdentity(supabase);
    if (!identity) {
      return errorResponse(401, 'UNAUTHORIZED', 'Authentication required');
    }

    if (!isJsonContentType(request)) {
      return errorResponse(
        415,
        'UNSUPPORTED_MEDIA_TYPE',
        'Content-Type must be application/json',
      );
    }

    const bodyResult = await parseJsonObject(request);
    if (!bodyResult.ok) {
      return errorResponse(400, 'INVALID_JSON', 'Request body must be a valid JSON object');
    }

    const parsedBody = createTaskSchema.safeParse(bodyResult.data);
    if (!parsedBody.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        'Invalid task data',
        formatZodFieldErrors(parsedBody.error),
      );
    }

    const { title, description, priority, status, deadline } = parsedBody.data;

    // user_id is intentionally omitted so Postgres defaults it to auth.uid()
    // and RLS enforces ownership via WITH CHECK.
    const { data, error } = await supabase
      .from('tasks')
      .insert({
        title,
        description,
        priority,
        status,
        deadline,
      })
      .select('id, user_id, title, description, priority, status, deadline, created_at, updated_at')
      .single();

    if (error || !data) {
      console.error('POST /api/tasks failed:', error?.code);
      return errorResponse(500, 'INTERNAL_ERROR', 'Failed to create task');
    }

    return jsonResponse({ task: data }, 201);
  } catch (err) {
    console.error('POST /api/tasks unexpected error:', err);
    return errorResponse(500, 'INTERNAL_ERROR', 'An unexpected error occurred');
  }
}

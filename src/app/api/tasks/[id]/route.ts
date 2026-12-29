import type { NextRequest } from 'next/server';
import {
  errorResponse,
  formatZodFieldErrors,
  isJsonContentType,
  isSameOriginRequest,
  jsonResponse,
  noContentResponse,
  parseJsonObject,
} from '@/lib/api/http';
import { createSupabaseServerClient, getVerifiedIdentity } from '@/lib/supabase/server';
import { taskIdSchema, updateTaskSchema } from '@/lib/validation/tasks';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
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

    const { id } = await context.params;
    const parsedId = taskIdSchema.safeParse(id);
    if (!parsedId.success) {
      return errorResponse(400, 'VALIDATION_ERROR', 'Invalid task ID', {
        id: ['Invalid task ID'],
      });
    }

    const bodyResult = await parseJsonObject(request);
    if (!bodyResult.ok) {
      return errorResponse(400, 'INVALID_JSON', 'Request body must be a valid JSON object');
    }

    const parsedBody = updateTaskSchema.safeParse(bodyResult.data);
    if (!parsedBody.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        'Invalid update data',
        formatZodFieldErrors(parsedBody.error),
      );
    }

    const updates: {
      title?: string;
      description?: string | null;
      priority?: 'low' | 'medium' | 'high';
      status?: 'todo' | 'in_progress' | 'done';
      deadline?: string | null;
    } = {};

    if (parsedBody.data.title !== undefined) updates.title = parsedBody.data.title;
    if (parsedBody.data.description !== undefined) updates.description = parsedBody.data.description;
    if (parsedBody.data.priority !== undefined) updates.priority = parsedBody.data.priority;
    if (parsedBody.data.status !== undefined) updates.status = parsedBody.data.status;
    if (parsedBody.data.deadline !== undefined) updates.deadline = parsedBody.data.deadline;

    const { data, error } = await supabase
      .from('tasks')
      .update(updates)
      .eq('id', parsedId.data)
      .eq('user_id', identity.userId)
      .select('id, user_id, title, description, priority, status, deadline, created_at, updated_at')
      .maybeSingle();

    if (error) {
      console.error('PATCH /api/tasks/[id] failed:', error.code);
      return errorResponse(500, 'INTERNAL_ERROR', 'Failed to update task');
    }

    if (!data) {
      return errorResponse(404, 'NOT_FOUND', 'Task not found');
    }

    return jsonResponse({ task: data }, 200);
  } catch (err) {
    console.error('PATCH /api/tasks/[id] unexpected error:', err);
    return errorResponse(500, 'INTERNAL_ERROR', 'An unexpected error occurred');
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    if (!isSameOriginRequest(request)) {
      return errorResponse(403, 'FORBIDDEN', 'Cross-origin request rejected');
    }

    const supabase = await createSupabaseServerClient();
    const identity = await getVerifiedIdentity(supabase);
    if (!identity) {
      return errorResponse(401, 'UNAUTHORIZED', 'Authentication required');
    }

    const { id } = await context.params;
    const parsedId = taskIdSchema.safeParse(id);
    if (!parsedId.success) {
      return errorResponse(400, 'VALIDATION_ERROR', 'Invalid task ID', {
        id: ['Invalid task ID'],
      });
    }

    const { data, error } = await supabase
      .from('tasks')
      .delete()
      .eq('id', parsedId.data)
      .eq('user_id', identity.userId)
      .select('id')
      .maybeSingle();

    if (error) {
      console.error('DELETE /api/tasks/[id] failed:', error.code);
      return errorResponse(500, 'INTERNAL_ERROR', 'Failed to delete task');
    }

    if (!data) {
      return errorResponse(404, 'NOT_FOUND', 'Task not found');
    }

    return noContentResponse();
  } catch (err) {
    console.error('DELETE /api/tasks/[id] unexpected error:', err);
    return errorResponse(500, 'INTERNAL_ERROR', 'An unexpected error occurred');
  }
}

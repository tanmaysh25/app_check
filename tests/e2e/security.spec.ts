import { expect, test } from '@playwright/test';
import {
  createAuthenticatedSupabaseClient,
  createTestUser,
  registerViaUI,
} from './helpers';

test.describe('API contract, CSRF, and cross-user isolation', () => {
  test('signed-out API requests return 401 on every endpoint', async ({ request }) => {
    const fakeId = '123e4567-e89b-12d3-a456-426614174000';

    expect((await request.get('/api/tasks')).status()).toBe(401);
    expect(
      (
        await request.post('/api/tasks', {
          data: { title: 'Blocked' },
        })
      ).status(),
    ).toBe(401);
    expect(
      (
        await request.patch(`/api/tasks/${fakeId}`, {
          data: { status: 'done' },
        })
      ).status(),
    ).toBe(401);
    expect((await request.delete(`/api/tasks/${fakeId}`)).status()).toBe(401);
  });

  test('API enforces 400 validation errors, 415 content type, 403 cross-origin, and 404 double delete', async ({
    page,
  }) => {
    const user = createTestUser('Api');
    await registerViaUI(page, user);
    const req = page.context().request;

    // 415 wrong content type on POST
    const postWrongCt = await req.post('/api/tasks', {
      headers: { 'content-type': 'text/plain' },
      data: 'title=plain',
    });
    expect(postWrongCt.status()).toBe(415);

    // 403 cross-origin mutation on POST
    const postCrossOrigin = await req.post('/api/tasks', {
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.example.com',
      },
      data: JSON.stringify({ title: 'CSRF attempt' }),
    });
    expect(postCrossOrigin.status()).toBe(403);

    // 400 malformed JSON
    const malformed = await req.post('/api/tasks', {
      headers: { 'content-type': 'application/json' },
      data: '{broken json',
    });
    expect(malformed.status()).toBe(400);
    const malformedBody = await malformed.json();
    expect(malformedBody).toHaveProperty('code');
    expect(malformedBody).toHaveProperty('message');
    expect(malformedBody).toHaveProperty('fieldErrors');

    // 400 unknown field / spoofed user_id / invalid date
    const unknownField = await req.post('/api/tasks', {
      data: { title: 'Ok', extra: true },
    });
    expect(unknownField.status()).toBe(400);

    const spoofedUser = await req.post('/api/tasks', {
      data: { title: 'Ok', user_id: '123e4567-e89b-12d3-a456-426614174000' },
    });
    expect(spoofedUser.status()).toBe(400);

    const invalidDate = await req.post('/api/tasks', {
      data: { title: 'Ok', deadline: '2026-02-30' },
    });
    expect(invalidDate.status()).toBe(400);

    // 400 bad uuid
    expect(
      (await req.patch('/api/tasks/not-a-uuid', { data: { status: 'done' } })).status(),
    ).toBe(400);
    expect((await req.delete('/api/tasks/not-a-uuid')).status()).toBe(400);

    // Create valid task for PATCH & DELETE checks
    const createdRes = await req.post('/api/tasks', {
      data: { title: 'Lifecycle check' },
    });
    expect(createdRes.status()).toBe(201);
    const { task } = await createdRes.json();

    // 415 wrong content type on PATCH
    const patchWrongCt = await req.patch(`/api/tasks/${task.id}`, {
      headers: { 'content-type': 'text/plain' },
      data: 'status=done',
    });
    expect(patchWrongCt.status()).toBe(415);

    // 403 cross-origin mutation on PATCH and DELETE
    const patchCrossOrigin = await req.patch(`/api/tasks/${task.id}`, {
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.example.com',
      },
      data: JSON.stringify({ status: 'done' }),
    });
    expect(patchCrossOrigin.status()).toBe(403);

    const deleteCrossOrigin = await req.delete(`/api/tasks/${task.id}`, {
      headers: { origin: 'https://evil.example.com' },
    });
    expect(deleteCrossOrigin.status()).toBe(403);

    // 400 empty PATCH
    const emptyPatch = await req.patch(`/api/tasks/${task.id}`, { data: {} });
    expect(emptyPatch.status()).toBe(400);

    // 204 DELETE, then 404 deleting twice
    expect((await req.delete(`/api/tasks/${task.id}`)).status()).toBe(204);
    expect((await req.delete(`/api/tasks/${task.id}`)).status()).toBe(404);
  });

  test('users A and B are strictly isolated via UI, API, and direct Supabase RLS client', async ({
    browser,
  }) => {
    const userA = createTestUser('UserA');
    const userB = createTestUser('UserB');

    const contextA = await browser.newContext();
    const pageA = await contextA.newPage();
    await registerViaUI(pageA, userA);

    const createRes = await pageA.context().request.post('/api/tasks', {
      data: { title: 'User A Confidential Task' },
    });
    expect(createRes.status()).toBe(201);
    const { task: taskA } = await createRes.json();

    const contextB = await browser.newContext();
    const pageB = await contextB.newPage();
    await registerViaUI(pageB, userB);

    // UI isolation: B cannot see A's task
    await expect(pageB.getByText('User A Confidential Task')).toHaveCount(0);

    // API isolation: B cannot list, update, or delete A's task
    const listResB = await pageB.context().request.get('/api/tasks');
    expect(listResB.status()).toBe(200);
    const listBodyB = await listResB.json();
    expect(listBodyB.tasks.find((t: { id: string }) => t.id === taskA.id)).toBeUndefined();

    expect(
      (
        await pageB.context().request.patch(`/api/tasks/${taskA.id}`, {
          data: { title: 'Hacked' },
        })
      ).status(),
    ).toBe(404);
    expect((await pageB.context().request.delete(`/api/tasks/${taskA.id}`)).status()).toBe(404);

    // Direct Supabase RLS isolation with B's token
    const { client: clientB } = await createAuthenticatedSupabaseClient(
      userB.email,
      userB.password,
    );

    const { data: selectRows } = await clientB.from('tasks').select('*').eq('id', taskA.id);
    expect(selectRows).toEqual([]);

    const { data: updatedRows } = await clientB
      .from('tasks')
      .update({ title: 'RLS bypass attempt' })
      .eq('id', taskA.id)
      .select('*');
    expect(updatedRows).toEqual([]);

    const { data: deletedRows } = await clientB
      .from('tasks')
      .delete()
      .eq('id', taskA.id)
      .select('*');
    expect(deletedRows).toEqual([]);

    // Inserting a row with A's user_id as B must fail RLS WITH CHECK
    const { error: spoofInsertError } = await clientB.from('tasks').insert({
      title: 'Spoofed owner task',
      user_id: taskA.user_id,
    });
    expect(spoofInsertError).not.toBeNull();

    // Verify A's task is untouched
    const listResA = await pageA.context().request.get('/api/tasks');
    const listBodyA = await listResA.json();
    expect(
      listBodyA.tasks.find((t: { id: string; title: string }) => t.id === taskA.id)?.title,
    ).toBe('User A Confidential Task');

    await contextA.close();
    await contextB.close();
  });
});

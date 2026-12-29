import { expect, test } from '@playwright/test';
import {
  createAuthenticatedSupabaseClient,
  createTestUser,
  loginViaUI,
  registerViaUI,
} from './helpers';

test.describe('Authentication and route protection', () => {
  test('signed-out visit to /dashboard redirects to /login', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });

  test('signed-out visit to / redirects to /login', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('validates invalid email, short password, and mismatched confirmation', async ({ page }) => {
    await page.goto('/register');

    await page.getByLabel('Full name').fill('Test Person');
    await page.getByLabel('Email').fill('not-an-email');
    await page.getByLabel('Password', { exact: true }).fill('short');
    await page.getByLabel('Confirm password').fill('different');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.getByText('Enter a valid email address')).toBeVisible();
    await expect(page.getByText('Password must be at least 8 characters')).toBeVisible();
    await expect(page.getByText('Passwords do not match')).toBeVisible();
  });

  test('registration creates users row, duplicate email is rejected, login/refresh/logout work', async ({
    page,
  }) => {
    const user = createTestUser('Auth');

    // Valid registration
    await registerViaUI(page, user);

    // Verify public.users row was populated by trigger using the user's own token
    const { client, user: authUser } = await createAuthenticatedSupabaseClient(
      user.email,
      user.password,
    );
    const { data: profile, error: profileError } = await client
      .from('users')
      .select('id, email, full_name')
      .eq('id', authUser.id)
      .single();

    expect(profileError).toBeNull();
    expect(profile).toMatchObject({
      id: authUser.id,
      email: user.email,
      full_name: user.fullName,
    });

    // Signed-in visit to /login and / redirects to /dashboard
    await page.goto('/login');
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto('/');
    await expect(page).toHaveURL(/\/dashboard$/);

    // Session survives page reload
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(user.fullName)).toBeVisible();

    // Create a task to verify Back button after logout reveals no task data
    const secretTitle = `Private Task ${Date.now()}`;
    await page.getByRole('button', { name: 'New task' }).click();
    await page.getByLabel('Title').fill(secretTitle);
    await page.getByRole('button', { name: 'Create task' }).click();
    await expect(page.getByText(secretTitle)).toBeVisible();

    // Logout ends session and redirects to /login
    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // Back button must not reveal task data
    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText(secretTitle)).toHaveCount(0);

    // Duplicate email rejected
    await page.goto('/register');
    await page.getByLabel('Full name').fill('Duplicate User');
    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill(user.password);
    await page.getByLabel('Confirm password').fill(user.password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('alert')).toContainText(/already exists/i);

    // Wrong password rejected
    await page.goto('/login');
    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill('WrongPassword123!');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText(/invalid email or password/i);

    // Valid login succeeds
    await loginViaUI(page, user.email, user.password);
    await expect(page.getByText(secretTitle)).toBeVisible();
  });
});

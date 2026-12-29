import { expect, test } from '@playwright/test';
import { createTestUser, localDateOffset, registerViaUI } from './helpers';

test.describe('Tasks CRUD, validation, filtering, and display', () => {
  test('create, edit, status/priority updates, deadline clearing, filters, cancel, and delete', async ({
    page,
  }) => {
    const user = createTestUser('Crud');
    await registerViaUI(page, user);

    // Create task with all fields
    const yesterday = localDateOffset(-1);
    const today = localDateOffset(0);
    const tomorrow = localDateOffset(1);

    await page.getByRole('button', { name: 'New task' }).click();
    await page.getByLabel('Title').fill('Quarterly Review');
    await page.getByLabel('Description').fill('Prepare summary slides');
    await page.getByLabel('Priority').selectOption('high');
    await page.getByLabel('Status').selectOption('in_progress');
    await page.getByLabel('Deadline').fill(yesterday);
    await page.getByRole('button', { name: 'Create task' }).click();

    await expect(page.getByText('Quarterly Review')).toBeVisible();
    await expect(page.getByText('Prepare summary slides')).toBeVisible();

    // Title-only task gets defaults (medium, todo, no deadline)
    await page.getByRole('button', { name: 'New task' }).click();
    await page.getByLabel('Title').fill('Title Only Task');
    await page.getByRole('button', { name: 'Create task' }).click();
    const defaultRow = page.locator('tbody tr', { hasText: 'Title Only Task' });
    await expect(defaultRow).toBeVisible();
    await expect(defaultRow.getByText('Medium')).toBeVisible();
    await expect(defaultRow.getByLabel('Status for Title Only Task')).toHaveValue('todo');

    // Validation in modal: empty, whitespace-only, 121-char title, 1001-char description
    await page.getByRole('button', { name: 'New task' }).click();
    await page.getByLabel('Title').fill('   ');
    await page.getByRole('button', { name: 'Create task' }).click();
    await expect(page.getByText('Title is required')).toBeVisible();

    await page.getByLabel('Title').fill('x'.repeat(121));
    await page.getByRole('button', { name: 'Create task' }).click();
    await expect(page.getByText('Title must be 120 characters or fewer')).toBeVisible();

    await page.getByLabel('Title').fill('Valid title');
    await page.getByLabel('Description').fill('d'.repeat(1001));
    await page.getByRole('button', { name: 'Create task' }).click();
    await expect(page.getByText('Description must be 1000 characters or fewer')).toBeVisible();

    // 120-char title passes
    const title120 = 'T'.repeat(120);
    await page.getByLabel('Title').fill(title120);
    await page.getByLabel('Description').fill('');
    await page.getByRole('button', { name: 'Create task' }).click();
    await expect(page.getByText(title120)).toBeVisible();

    // Double-click creates only one task
    const doubleClickTitle = 'Single Creation Task';
    await page.getByRole('button', { name: 'New task' }).click();
    await page.getByLabel('Title').fill(doubleClickTitle);
    const createBtn = page.getByRole('button', { name: 'Create task' });
    await createBtn.dblclick();
    await expect(page.locator('tbody tr', { hasText: doubleClickTitle })).toHaveCount(1);

    // Edit and cancel leaves data unchanged
    await page.getByRole('button', { name: 'Edit Quarterly Review' }).click();
    await page.getByLabel('Title').fill('Unsaved Edit');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Quarterly Review')).toBeVisible();
    await expect(page.getByText('Unsaved Edit')).toHaveCount(0);

    // Inline status change persists after reload
    await page.getByLabel('Status for Quarterly Review').selectOption('done');
    await page.reload();
    await expect(page.getByLabel('Status for Quarterly Review')).toHaveValue('done');

    // Edit title, priority, and clear deadline; persists after reload
    await page.getByRole('button', { name: 'Edit Quarterly Review' }).click();
    await page.getByLabel('Title').fill('Quarterly Review Final');
    await page.getByLabel('Priority').selectOption('low');
    await page.getByRole('button', { name: 'Clear' }).click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.reload();
    const updatedRow = page.locator('tbody tr', { hasText: 'Quarterly Review Final' });
    await expect(updatedRow).toBeVisible();
    await expect(updatedRow.getByText('Low')).toBeVisible();
    await expect(updatedRow.locator('.tf-deadline')).toHaveText('—');

    // Overdue logic for yesterday, today, and tomorrow
    const createWithDate = async (title: string, deadline: string) => {
      await page.getByRole('button', { name: 'New task' }).click();
      await page.getByLabel('Title').fill(title);
      await page.getByLabel('Deadline').fill(deadline);
      await page.getByRole('button', { name: 'Create task' }).click();
      await expect(page.locator('tbody tr', { hasText: title })).toBeVisible();
    };
    await createWithDate('Due Yesterday', yesterday);
    await createWithDate('Due Today', today);
    await createWithDate('Due Tomorrow', tomorrow);

    await expect(
      page.locator('tbody tr', { hasText: 'Due Yesterday' }).locator('[data-overdue="true"]'),
    ).toBeVisible();
    await expect(
      page.locator('tbody tr', { hasText: 'Due Today' }).locator('[data-overdue="false"]'),
    ).toBeVisible();
    await expect(
      page.locator('tbody tr', { hasText: 'Due Tomorrow' }).locator('[data-overdue="false"]'),
    ).toBeVisible();

    // Filters and search combine correctly
    await page.getByLabel('Filter by status').selectOption('done');
    await page.getByLabel('Filter by priority').selectOption('low');
    await page.getByLabel('Search tasks').fill('Final');
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect(page.getByText('Quarterly Review Final')).toBeVisible();
    await page.getByLabel('Search tasks').fill('NoMatchXYZ');
    await expect(page.getByText('No matching tasks')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();

    // Delete cancel keeps task; confirm removes permanently
    await page.getByRole('button', { name: 'Delete Quarterly Review Final' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Quarterly Review Final')).toBeVisible();

    await page.getByRole('button', { name: 'Delete Quarterly Review Final' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('Quarterly Review Final')).toHaveCount(0);
    await page.reload();
    await expect(page.getByText('Quarterly Review Final')).toHaveCount(0);
  });

  test('renders script text safely, handles long unbroken titles, and fits 360px viewport', async ({
    page,
  }) => {
    const user = createTestUser('Display');
    await registerViaUI(page, user);

    let dialogTriggered = false;
    page.on('dialog', async (dialog) => {
      dialogTriggered = true;
      await dialog.dismiss();
    });

    const xssTitle = '<script>window.__xss=true;alert("xss")</script>';
    await page.getByRole('button', { name: 'New task' }).click();
    await page.getByLabel('Title').fill(xssTitle);
    await page.getByRole('button', { name: 'Create task' }).click();
    await expect(page.getByText(xssTitle)).toBeVisible();
    expect(dialogTriggered).toBe(false);
    expect(await page.evaluate(() => Boolean((window as { __xss?: boolean }).__xss))).toBe(false);

    const longUnbroken = 'A'.repeat(100);
    await page.getByRole('button', { name: 'New task' }).click();
    await page.getByLabel('Title').fill(longUnbroken);
    await page.getByRole('button', { name: 'Create task' }).click();
    await expect(page.getByText(longUnbroken)).toBeVisible();

    await page.setViewportSize({ width: 360, height: 740 });
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
  });
});

import { expect, test, type Page } from '@playwright/test';

// The paths nobody may find broken. Details belong in the API tests.

/** Everything the browser complains about while `page` is used. */
function problems(page: Page) {
  const found: string[] = [];
  page.on('pageerror', (e) => found.push(e.message));
  page.on('console', (m) => {
    // A refused request shows up here too; the tests that expect one look at the page instead.
    if (m.type() === 'error' && !m.text().startsWith('Failed to load')) found.push(m.text());
  });
  return found;
}

const sidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('start page: a link to a part of it shows that part and what is above', async ({ page }) => {
  const found = problems(page);
  await page.goto('/#how');
  await expect(page.getByRole('heading', { name: 'Three steps to a live mock' })).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'Add endpoints' })).toBeVisible();
  await expect(page.locator('#features [data-reveal="hidden"]')).toHaveCount(0);
  expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0);
  expect(found).toEqual([]);
});

test('light stays light on a computer set to dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/#how');
  const html = page.locator('html');
  await expect(html).toHaveClass(/\bdark\b/);

  await page.getByRole('button', { name: /^Theme/ }).click();
  await page.getByRole('menuitem', { name: 'Light' }).click();
  await expect(html).not.toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(html).not.toHaveClass(/\bdark\b/);
  // Keeps Chrome's auto dark mode and Dark Reader from darkening it again.
  await expect(html).toHaveCSS('color-scheme', /only/);
  await expect(page.locator('meta[name="darkreader-lock"]')).toHaveCount(1);
});

test('signed out: the app asks to sign in, and says when that fails', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/auth\/login/);
  await page.getByLabel('Email').fill('nobody@mockflow.test');
  await page.getByLabel('Password', { exact: true }).fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /\w/ })).toBeVisible();
  await expect(page).toHaveURL(/\/auth\/login/);
});

test('from a new account to a mock that answers', async ({ page, request }, info) => {
  const found = problems(page);
  const id = `${info.project.name}-${Date.now().toString(36)}`;

  await page.goto('/auth/register');
  await page.getByLabel('Name').fill('Browser Test');
  await page.getByLabel('Email').fill(`browser-${id}@mockflow.test`);
  await page.getByLabel('Password', { exact: true }).fill('browser-test-pw');
  await page.getByLabel('Confirm password').fill('browser-test-pw');
  await page.getByRole('button', { name: 'Create account' }).click();

  await page.getByLabel('Company name').fill(`Browser ${id}`);
  await page.getByRole('button', { name: 'Create company' }).click();
  await expect(page.getByText('0 of 3 done')).toBeVisible();

  await page.goto('/dashboard/projects');
  await page.getByRole('button', { name: 'New project' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill(`Shop ${id}`);
  await dialog.getByText('Public', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Create project' }).click();

  // The new project opens by itself.
  await expect(page.getByRole('heading', { name: `Shop ${id}` })).toBeVisible();
  await page.getByRole('button', { name: 'New endpoint' }).first().click();
  await page.getByLabel('Path', { exact: true }).fill('/hello');
  await page.getByRole('button', { name: 'Create endpoint' }).click();
  await expect(page.getByRole('button', { name: 'Edit GET /hello' })).toBeVisible();

  const address = await page
    .getByText(/\/mock\/[^ ]+\/hello$/)
    .first()
    .innerText();
  expect((await request.get(address.trim())).status()).toBe(200);

  // A delete can be taken back; until then the mock still answers.
  const row = page.getByRole('button', { name: 'Edit GET /hello' });
  const remove = async () => {
    await page.getByRole('button', { name: 'Delete GET /hello' }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(row).toBeHidden();
  };
  await remove();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(row).toBeVisible();
  await remove();
  await page.reload(); // leaving the page doesn't undo it
  await expect.poll(async () => (await request.get(address.trim())).status()).toBe(404);
  await page.reload();
  await expect(page.getByText('No endpoints yet')).toBeVisible();

  expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0);
  expect(found).toEqual([]);
});

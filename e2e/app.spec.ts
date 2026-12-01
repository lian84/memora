import { expect, test } from '@playwright/test';

const password = 'e2e-memora-password-123';

test.describe.configure({ mode: 'serial' });

test('first-run setup, administration, mobile shell and login', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await expect(page.locator('.auth-card')).toBeVisible();
  await expect(page.locator('#auth-title')).toContainText('Crea la password');

  const setupPasswords = page.locator('.auth-card input[type="password"]');
  await setupPasswords.nth(0).fill(password);
  await setupPasswords.nth(1).fill(password);
  await page.locator('.auth-card button[type="submit"]').click();

  await expect(page.locator('.sidebar')).toBeVisible();
  await expect(page.locator('.new-chat-button')).toBeVisible();

  const manifest = await page.evaluate(async () => (await fetch('/site.webmanifest')).json());
  expect(manifest.name).toBe('Memora');
  expect(manifest.display).toBe('standalone');

  await page.getByRole('button', { name: 'Impostazioni', exact: true }).click();
  await expect(page.locator('.admin-settings')).toBeVisible();
  await expect(page.locator('.admin-settings h2')).toHaveText('Impostazioni');
  await expect(page.locator('.admin-side-nav')).toBeVisible();
  await expect(page.locator('.admin-mobile-nav')).toBeHidden();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.admin-mobile-nav')).toBeVisible();
  await expect(page.locator('.admin-side-nav')).toBeHidden();
  await page.getByRole('button', { name: 'Torna alla chat' }).click();
  await expect(page.locator('.admin-settings')).toBeHidden();

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('.new-chat-button').click();
  await expect(page.locator('.composer-input')).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const composer = await page.locator('.composer-input').boundingBox();
  expect(composer?.width ?? 0).toBeGreaterThan(300);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: 'Esci da Memora' }).click();
  await expect(page.locator('.auth-card')).toBeVisible();
  await expect(page.locator('#auth-title')).toContainText('Bentornato');

  await page.locator('.auth-card input[type="password"]').fill(password);
  await page.locator('.auth-card button[type="submit"]').click();
  await expect(page.locator('.sidebar')).toBeVisible();

  expect(pageErrors).toEqual([]);
});

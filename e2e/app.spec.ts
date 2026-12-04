import { expect, test } from '@playwright/test';

const password = 'e2e-memora-password-123';

test.describe.configure({ mode: 'serial' });

test('first-run setup, administration, mobile shell, login and fake chat stream', async ({ page }) => {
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

  await page.getByRole('button', { name: 'Ufficio', exact: true }).click();
  await expect(page.locator('.office-page h2')).toHaveText('Ufficio');
  await expect(page.getByRole('tab', { name: 'Regia' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Task' })).toBeVisible();
  await expect(page.locator('.office-project-picker')).toBeVisible();
  await expect(page.locator('.composer-input')).toBeVisible();
  await page.getByRole('tab', { name: 'Specialisti' }).click();
  await expect(page.locator('.office-specialist-card')).toHaveCount(4);
  await page.getByRole('tab', { name: 'Task' }).click();
  await expect(page.locator('.office-kanban')).toBeVisible();
  await page.getByRole('button', { name: 'Chiudi', exact: true }).click();
  await expect(page.locator('.office-page')).toBeHidden();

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

  // Fake only the turn stream for this E2E test: the real server still owns
  // sessions, auth and history, while the assistant response is deterministic.
  await page.locator('.new-chat-button').click();
  await expect(page.locator('.composer-input')).toBeVisible();
  const sessionId = new URL(page.url()).searchParams.get('session');
  expect(sessionId).toBeTruthy();
  const turnId = 'e2e-turn-1';
  let messages = [
    { role: 'user', content: 'Ciao E2E', timestamp: Date.now() - 1_000, entryId: 'e2e-user-1' },
    { role: 'assistant', content: 'Risposta dal provider fake.', timestamp: Date.now(), entryId: 'e2e-assistant-1' },
  ];
  await page.route('**/api/sessions/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === 'POST' && /^\/api\/sessions\/[^/]+\/turns$/.test(path)) {
      const body = request.postDataJSON() as { text?: string } | null;
      messages = [
        { role: 'user', content: body?.text ?? 'Ciao E2E', timestamp: Date.now() - 1_000, entryId: 'e2e-user-1' },
        { role: 'assistant', content: 'Risposta dal provider fake.', timestamp: Date.now(), entryId: 'e2e-assistant-1' },
      ];
      return route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({
          turn: {
            turnId, sessionId, status: 'running', createdAt: Date.now(), updatedAt: Date.now(),
            text: body?.text ?? 'Ciao E2E', firstSeq: 1, lastSeq: 0, source: 'web',
          },
        }),
      });
    }
    if (request.method() === 'GET' && /\/turns\/[^/]+\/events$/.test(path)) {
      const events = [
        { type: 'turn_status', payload: { status: 'running' }, seq: 1 },
        { type: 'message_update', payload: { assistantMessageEvent: { type: 'text_delta', delta: 'Risposta ' } }, seq: 2 },
        { type: 'message_update', payload: { assistantMessageEvent: { type: 'text_delta', delta: 'dal provider fake.' } }, seq: 3 },
        { type: 'turn_status', payload: { status: 'completed' }, seq: 4 },
        { type: 'turn_complete', payload: { status: 'completed' }, seq: 5 },
      ];
      return route.fulfill({
        status: 200,
        headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
        body: events.map(event => `data: ${JSON.stringify({ ...event, sessionId, timestamp: Date.now() })}\n\n`).join(''),
      });
    }
    if (request.method() === 'GET' && /^\/api\/sessions\/[^/]+\/messages$/.test(path)) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ messages }) });
    }
    return route.fallback();
  });

  await page.locator('.composer-input').fill('Ciao E2E');
  await page.locator('.send-button').click();
  await expect(page.getByText('Ciao E2E')).toBeVisible();
  await expect(page.getByText('Risposta dal provider fake.')).toBeVisible();

  expect(pageErrors).toEqual([]);
});

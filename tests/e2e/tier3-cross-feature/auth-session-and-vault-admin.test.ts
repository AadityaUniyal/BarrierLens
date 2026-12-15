/**
 * BarrierLens - Tier 3 Pairwise Cross-Feature Test Suite
 * Auth Session Revocation, API Keys & Webhook Administration (auth-session-and-vault-admin.test.ts)
 *
 * Tests real Better Auth SSR sessions against /login, /dashboard/settings,
 * /api/integrations/api-keys, and /api/integrations/webhooks (gated on DB availability).
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { BrowserContext, Page } from 'playwright';

import { ensureServerRunning, stopServer } from '../harness/server-fixture';
import { createPage, closeBrowser, navigateTo } from '../harness/browser-fixture';
import {
  authenticateContextSession,
  cleanupTestUsersByEmail,
  isDatabaseReady,
} from '../harness/auth-helper';
import { BASE_URL, ROUTES, VIEWPORTS } from '../harness/config';

describe('Tier 3: Auth Session Revocation, API Keys & Webhook Admin', () => {
  let page: Page;
  let context: BrowserContext;
  let dbReady = false;
  const createdEmails: string[] = [];

  before(async () => {
    await ensureServerRunning({ timeoutMs: 60000 });
    dbReady = await isDatabaseReady();
    const fixture = await createPage({ viewport: VIEWPORTS.desktop });
    page = fixture.page;
    context = fixture.context;
  });

  after(async () => {
    await context?.close().catch(() => {});
    await cleanupTestUsersByEmail(createdEmails);
    await closeBrowser();
    await stopServer();
    setTimeout(() => {
      process.exit(0);
    }, 100).unref();
  });

  it('1. unauthenticated requests to /api/integrations/api-keys and /api/integrations/webhooks return 401', async () => {
    const keysRes = await fetch(`${BASE_URL}${ROUTES.api.apiKeys}`);
    assert.equal(keysRes.status, 401);

    const hooksRes = await fetch(`${BASE_URL}${ROUTES.api.webhooks}`);
    assert.equal(hooksRes.status, 401);
  });

  it('2. authenticated user creates a read-only API key (201), sees one-time secret + copy button, and soft-revokes it', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }

    const user = await authenticateContextSession(context);
    createdEmails.push(user.email);

    await navigateTo(page, ROUTES.settings);
    await page.waitForSelector('#key-name', { timeout: 10000 });

    // Uncheck audits:write to create a read-only key
    const checkboxes = page.locator('fieldset.scope-group input[type="checkbox"]');
    assert.equal(await checkboxes.count(), 2);
    await checkboxes.nth(1).uncheck();

    await page.fill('#key-name', 'E2E Read-Only CI');
    await page.locator('form button[type="submit"]:has-text("Create API key")').click();

    const secretRegion = page.locator('[role="region"][aria-label="New API key secret"]');
    await secretRegion.waitFor({ state: 'visible', timeout: 10000 });
    const secretText = await secretRegion.locator('pre').textContent();
    assert.ok(secretText?.startsWith('bl_live_'), 'One-time secret must start with bl_live_');
    assert.equal(await secretRegion.locator('button:has-text("Copy key")').count(), 1);

    // Input must reset after creation
    assert.equal(await page.inputValue('#key-name'), '');

    // Key appears in active list with audits:read scope
    const row = page.locator('.run-list .run-row', { hasText: 'E2E Read-Only CI' });
    await row.waitFor({ state: 'visible', timeout: 10000 });
    assert.ok((await row.textContent())?.includes('audits:read'));

    // Verify created API key works on GET /api/runs/list and is blocked on POST /api/audit/enqueue
    const listWithKey = await fetch(`${BASE_URL}${ROUTES.api.runsList}`, {
      headers: { Authorization: `Bearer ${secretText?.trim()}` },
    });
    assert.equal(listWithKey.status, 200);
    const listJson = (await listWithKey.json()) as { authenticated?: boolean };
    assert.equal(listJson.authenticated, true);

    const writeWithReadKey = await fetch(`${BASE_URL}${ROUTES.api.auditEnqueue}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretText?.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ targetUrl: 'https://example.com', goal: 'Test' }),
    });
    assert.equal(writeWithReadKey.status, 401);

    // Inline revoke confirmation (no window.confirm)
    await row.locator('button:has-text("Revoke")').click();
    await row.locator('button:has-text("Confirm revoke")').click();
    await row.waitFor({ state: 'detached', timeout: 10000 });

    // Revoked key is now rejected with 401
    const listAfterRevoke = await fetch(`${BASE_URL}${ROUTES.api.runsList}`, {
      headers: { Authorization: `Bearer ${secretText?.trim()}` },
    });
    assert.equal(listAfterRevoke.status, 401);
  });

  it('3. signing out revokes SSR session cookie and immediately locks /dashboard/settings', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }

    await navigateTo(page, ROUTES.settings);
    await page.waitForSelector('.workspace-top button:has-text("Sign out")', { timeout: 10000 });
    await page.locator('.workspace-top button:has-text("Sign out")').click();
    await page.waitForURL('**/login**', { timeout: 10000 });

    await navigateTo(page, ROUTES.settings);
    await page.waitForURL('**/login**', { timeout: 10000 });
    assert.ok(page.url().includes('/login'));
  });
});

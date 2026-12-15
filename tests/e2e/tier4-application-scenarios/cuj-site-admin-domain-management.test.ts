/**
 * BarrierLens - Tier 4 Real-World Application Scenario
 * CUJ 3: Site Admin Saved Targets Management (cuj-site-admin-domain-management.test.ts)
 *
 * Exercises the live Next.js application + real PostgreSQL API:
 * Authenticate SSR session -> /dashboard/targets ->
 * Create saved target -> Edit saved target -> Deep-link to /dashboard/studio?url=...&site=... ->
 * Remove target via accessible inline confirmation (no window.confirm).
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
import { ROUTES, VIEWPORTS } from '../harness/config';

describe('Tier 4: CUJ 3 - Site Admin Saved Targets Management Journey', () => {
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

  it('Completes full Saved Targets CRUD lifecycle against live Postgres & Studio deep-link', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }

    const user = await authenticateContextSession(context);
    createdEmails.push(user.email);

    await navigateTo(page, ROUTES.targets);
    await page.waitForSelector('#target-name', { timeout: 10000 });

    // 1. Save a public staging origin (8.8.8.8 / example.com - example.com resolves publicly)
    await page.fill('#target-name', 'Example Staging');
    await page.fill('#target-origin', 'https://example.com');
    await page.selectOption('#target-environment', 'staging');
    await page.locator('form button[type="submit"]:has-text("Save target")').click();

    const row = page.locator('.run-list .run-row', { hasText: 'Example Staging' });
    await row.waitFor({ state: 'visible', timeout: 10000 });
    assert.ok((await row.textContent())?.includes('https://example.com'));

    // 2. Edit target name
    await row.locator('button:has-text("Edit")').click();
    const editNameInput = row.locator('input[id^="edit-name-"]');
    await editNameInput.fill('Example Production');
    await row.locator('select[id^="edit-environment-"]').selectOption('production');
    await row.locator('button:has-text("Save changes")').click();

    const updatedRow = page.locator('.run-list .run-row', { hasText: 'Example Production' });
    await updatedRow.waitFor({ state: 'visible', timeout: 10000 });
    assert.ok((await updatedRow.textContent())?.includes('production'));

    // 3. Click Audit ↗ to deep-link into Studio with ?url= and ?site=
    await updatedRow.locator('a:has-text("Audit")').click();
    await page.waitForURL('**/dashboard/studio**', { timeout: 10000 });
    assert.equal(await page.inputValue('#target'), 'https://example.com');
    assert.ok((await page.locator('main').textContent())?.includes('linked to the saved target'));

    // 4. Return to /dashboard/targets and remove via accessible inline confirmation
    await navigateTo(page, ROUTES.targets);
    const removeRow = page.locator('.run-list .run-row', { hasText: 'Example Production' });
    await removeRow.waitFor({ state: 'visible', timeout: 10000 });
    await removeRow.locator('button:has-text("Remove")').click();
    await removeRow.locator('button:has-text("Confirm remove")').click();
    await removeRow.waitFor({ state: 'detached', timeout: 10000 });

    await page.waitForSelector('.empty h2:has-text("No saved targets yet.")', { timeout: 10000 });
  });
});

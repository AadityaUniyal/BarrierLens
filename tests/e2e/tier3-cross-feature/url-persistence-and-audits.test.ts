/**
 * BarrierLens - Tier 3 Pairwise Cross-Feature Test Suite
 * URL State Persistence & Studio Audits (url-persistence-and-audits.test.ts)
 *
 * Tests real Next.js App Router query-param synchronization on /dashboard/studio:
 * ?url=..., ?site=..., ?run=..., ?finding=..., browser reload restoration,
 * and clean state reset when navigating back to /dashboard/studio.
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

const RUN_UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FINDING_1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const FINDING_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';

const SAMPLE_RUN = {
  id: RUN_UUID,
  targetUrl: 'https://example.com/shop',
  goal: 'Navigate catalog and add item using keyboard',
  persona: 'keyboard',
  status: 'completed',
  startedAt: '2026-12-12T08:00:00Z',
  finishedAt: '2026-12-12T08:00:10Z',
  taskSuccess: false,
  effortRatio: 2.1,
  steps: [
    {
      idx: 1,
      persona: 'keyboard',
      actionType: 'press_key',
      key: 'Tab',
      tier: 0,
      activeElementBefore: 'body',
      activeElementAfter: '#search',
      timestamp: 1700000000000,
    },
  ],
  findings: [
    {
      id: FINDING_1,
      runId: RUN_UUID,
      stepIdx: 1,
      kind: 'missing_accessible_name',
      trustTier: 'proven',
      wcagRules: ['WCAG 4.1.2'],
      severity: 'high',
      severityScore: 7.4,
      title: 'Unlabeled Search Icon',
      summary: 'Search button lacks accessible name.',
      selector: 'button.search-submit',
      evidence: { selector: 'button.search-submit' },
    },
    {
      id: FINDING_2,
      runId: RUN_UUID,
      stepIdx: 1,
      kind: 'keyboard_trap',
      trustTier: 'proven',
      wcagRules: ['WCAG 2.1.2'],
      severity: 'critical',
      severityScore: 9.5,
      title: 'Filter Drawer Keyboard Trap',
      summary: 'Focus trapped inside filter drawer.',
      selector: '#filter-drawer',
      evidence: { selector: '#filter-drawer' },
    },
  ],
};

describe('Tier 3: URL State Persistence & Studio Query Synchronization', () => {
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

  it('1. ?url= and ?site= prefill Studio form and sync on client navigation', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }

    const user = await authenticateContextSession(context);
    createdEmails.push(user.email);

    const siteId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    await navigateTo(page, `${ROUTES.studio}?url=${encodeURIComponent('https://example.com/checkout')}&site=${siteId}`);
    await page.waitForSelector('#target', { timeout: 10000 });

    assert.equal(await page.inputValue('#target'), 'https://example.com/checkout');
    assert.ok((await page.locator('main').textContent())?.includes('linked to the saved target'));

    // Client navigation to different ?url= updates input state via studioKey remount
    await navigateTo(page, `${ROUTES.studio}?url=${encodeURIComponent('https://example.com/account')}`);
    assert.equal(await page.inputValue('#target'), 'https://example.com/account');
  });

  it('2. ?run= and ?finding= restore selected finding across reload and reset cleanly on New audit', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }

    await page.route(`**/api/audit/${RUN_UUID}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ run: SAMPLE_RUN, source: 'persisted_audit' }),
      })
    );
    await page.route('**/api/findings/triage**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ reviews: [] }),
      })
    );

    await navigateTo(page, `${ROUTES.studio}?run=${RUN_UUID}&finding=${FINDING_2}`);
    await page.waitForSelector('#finding-detail h2:has-text("Filter Drawer Keyboard Trap")', { timeout: 10000 });

    // Reload preserves deep-linked finding
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#finding-detail h2:has-text("Filter Drawer Keyboard Trap")', { timeout: 10000 });

    // Clicking New audit resets run, findings, and restores clean form
    await page.locator('a:has-text("New audit")').first().click();
    await page.waitForSelector('#target', { timeout: 10000 });
    assert.equal(await page.inputValue('#target'), '');
    assert.equal(await page.locator('.journey-review').count(), 0);
  });
});

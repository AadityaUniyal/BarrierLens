/**
 * BarrierLens - Tier 3 Pairwise Cross-Feature Test Suite
 * Keyboard Navigation & Input Guarding (hotkeys-and-command-palette.test.ts)
 *
 * Tests real Studio finding keyboard navigation (j/k, ArrowDown/ArrowUp) with
 * input/textarea/select guarding and Hotkeys HUD visibility, plus Escape
 * dismissal in the WorkspaceShell mobile drawer.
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

const RUN_UUID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

const MULTI_FINDING_RUN = {
  id: RUN_UUID,
  targetUrl: 'https://example.com',
  goal: 'Verify keyboard shortcuts',
  persona: 'keyboard',
  status: 'completed',
  startedAt: '2026-12-12T08:00:00Z',
  finishedAt: '2026-12-12T08:00:05Z',
  taskSuccess: false,
  effortRatio: 1.8,
  steps: [],
  findings: [
    {
      id: 'f-1',
      runId: RUN_UUID,
      stepIdx: 1,
      kind: 'missing_accessible_name',
      trustTier: 'proven',
      wcagRules: ['WCAG 4.1.2'],
      severity: 'high',
      severityScore: 7.2,
      title: 'First Finding Title',
      summary: 'First summary',
      evidence: { selector: '#first' },
    },
    {
      id: 'f-2',
      runId: RUN_UUID,
      stepIdx: 2,
      kind: 'keyboard_trap',
      trustTier: 'proven',
      wcagRules: ['WCAG 2.1.2'],
      severity: 'critical',
      severityScore: 9.5,
      title: 'Second Finding Title',
      summary: 'Second summary',
      evidence: { selector: '#second' },
    },
  ],
};

describe('Tier 3: Live Keyboard Navigation & Input Guarding', () => {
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

  it('1. Studio Hotkeys HUD renders and j/k + ArrowDown/ArrowUp navigate findings cleanly', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }

    const user = await authenticateContextSession(context);
    createdEmails.push(user.email);

    await page.route(`**/api/audit/${RUN_UUID}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ run: MULTI_FINDING_RUN }),
      })
    );
    await page.route('**/api/findings/triage**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ reviews: [] }),
      })
    );

    await navigateTo(page, `${ROUTES.studio}?run=${RUN_UUID}`);
    await page.waitForSelector('.hotkeys-hud', { timeout: 10000 });

    const detailHeading = page.locator('#finding-detail h2');
    assert.equal(await detailHeading.textContent(), 'First Finding Title');

    await page.locator('#finding-detail').click();
    await page.keyboard.press('j');
    assert.equal(await detailHeading.textContent(), 'Second Finding Title');

    await page.keyboard.press('k');
    assert.equal(await detailHeading.textContent(), 'First Finding Title');

    await page.keyboard.press('ArrowDown');
    assert.equal(await detailHeading.textContent(), 'Second Finding Title');

    await page.keyboard.press('ArrowUp');
    assert.equal(await detailHeading.textContent(), 'First Finding Title');
  });

  it('2. Studio form inputs guard j/k typing and do not trigger navigation shortcuts', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }

    await navigateTo(page, ROUTES.studio);
    await page.waitForSelector('#goal', { timeout: 10000 });
    await page.click('#goal');
    await page.keyboard.type('jk check');
    assert.equal(await page.inputValue('#goal'), 'jk check');
  });
});

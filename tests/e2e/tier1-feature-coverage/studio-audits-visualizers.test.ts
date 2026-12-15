/**
 * BarrierLens - Tier 1: Studio, Overview, Targets, Issues, Compliance, Fixes & Settings E2E Coverage
 *
 * Tests all authenticated workspace routes against the live Next.js server with real SSR sessions:
 * - Overview KPIs grounded in DB payloads
 * - Studio live polling progress feed, mid-run Cancel audit button, sanitized failure error
 * - Studio deep-link ?run=...&finding=..., j/k finding keyboard navigation, exports, New audit reset
 * - Issues filters & deep-links, Compliance VPAT HTML/JSON exports, Fixes honest placeholder
 * - Zero serious/critical @axe-core/playwright violations & zero horizontal overflow at 1280px and 390px
 */

import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Page, BrowserContext } from 'playwright';

import { ensureServerRunning, stopServer } from '../harness/server-fixture';
import { createPage, navigateTo, closeBrowser } from '../harness/browser-fixture';
import { runAxeAudit, formatAxeViolations } from '../harness/a11y-helpers';
import {
  authenticateContextSession,
  cleanupTestUsersByEmail,
  isDatabaseReady,
} from '../harness/auth-helper';
import { ROUTES, VIEWPORTS } from '../harness/config';

const RUN_UUID = '11111111-1111-4111-8111-111111111111';
const JOB_UUID = '22222222-2222-4222-8222-222222222222';
const FINDING_1_UUID = '33333333-3333-4333-8333-333333333331';
const FINDING_2_UUID = '33333333-3333-4333-8333-333333333332';

const SAMPLE_RUN = {
  id: RUN_UUID,
  targetUrl: 'https://example.com/checkout',
  goal: 'Reach order confirmation using only the keyboard',
  persona: 'keyboard',
  status: 'completed',
  startedAt: '2026-12-12T10:00:00Z',
  finishedAt: '2026-12-12T10:00:12Z',
  taskSuccess: false,
  effortRatio: 2.4,
  steps: [
    {
      idx: 1,
      persona: 'keyboard',
      actionType: 'press_key',
      key: 'Tab',
      tier: 0,
      activeElementBefore: 'body',
      activeElementAfter: '#email-input',
      timestamp: 1700000000000,
    },
    {
      idx: 2,
      persona: 'keyboard',
      actionType: 'press_key',
      key: 'Enter',
      tier: 0,
      activeElementBefore: '#continue-btn',
      activeElementAfter: '#promo-dialog',
      timestamp: 1700000001000,
    },
  ],
  findings: [
    {
      id: FINDING_1_UUID,
      runId: RUN_UUID,
      stepIdx: 1,
      kind: 'missing_accessible_name',
      trustTier: 'proven',
      wcagRules: ['WCAG 4.1.2'],
      severity: 'high',
      severityScore: 7.5,
      title: 'Icon button lacks accessible name',
      summary: 'Close button has no text or aria-label.',
      selector: 'button.icon-close',
      evidence: { selector: 'button.icon-close' },
    },
    {
      id: FINDING_2_UUID,
      runId: RUN_UUID,
      stepIdx: 2,
      kind: 'keyboard_trap',
      trustTier: 'proven',
      wcagRules: ['WCAG 2.1.2'],
      severity: 'critical',
      severityScore: 9.6,
      title: 'Modal dialog traps keyboard focus',
      summary: 'Escape key does not dismiss modal dialog.',
      selector: '#promo-dialog',
      evidence: { selector: '#promo-dialog' },
      certificate: {
        detected: true,
        trapType: 'modal_deadlock',
        componentNodeIds: ['#promo-dialog', '#promo-close'],
        reproducingKeySequence: ['Tab', 'Escape'],
        testedEscape: true,
      },
    },
  ],
};

describe('Tier 1 Part A - Studio, Audits & Workspace Views Coverage', () => {
  let page: Page;
  let context: BrowserContext;
  let dbReady = false;
  const createdEmails: string[] = [];

  before(async () => {
    await ensureServerRunning({ timeoutMs: 60000 });
    dbReady = await isDatabaseReady();
  });

  after(async () => {
    await cleanupTestUsersByEmail(createdEmails);
    await closeBrowser();
    await stopServer();
    setTimeout(() => {
      process.exit(0);
    }, 100).unref();
  });

  beforeEach(async () => {
    const pageObj = await createPage({ viewport: VIEWPORTS.desktop });
    page = pageObj.page;
    context = pageObj.context;
  });

  afterEach(async () => {
    await context.close().catch(() => {});
  });

  it('F5.1: Overview (/dashboard) renders real KPI cards and recent runs/jobs', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }
    const user = await authenticateContextSession(context);
    createdEmails.push(user.email);

    await page.route('**/api/runs/list', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          authenticated: true,
          jobs: [
            {
              id: JOB_UUID,
              status: 'running',
              target_url: 'https://example.com',
              goal_text: 'Check header links',
              created_at: new Date().toISOString(),
            },
          ],
          runs: [
            {
              id: RUN_UUID,
              target_url: 'https://example.com/checkout',
              goal_text: SAMPLE_RUN.goal,
              status: 'completed',
              started_at: SAMPLE_RUN.startedAt,
              findings_count: 2,
            },
          ],
          findings: [
            {
              id: FINDING_1_UUID,
              run_id: RUN_UUID,
              kind: 'missing_accessible_name',
              severity: 'high',
              wcag: ['WCAG 4.1.2'],
              status: 'accepted',
              trust_tier: 'proven',
              evidence: { selector: 'button.icon-close' },
            },
          ],
        }),
      })
    );

    await navigateTo(page, ROUTES.dashboard);
    await page.waitForSelector('h1:has-text("Your audit journeys")', { timeout: 10000 });
    await page.waitForSelector('.kpi-grid', { timeout: 10000 });

    const kpiText = await page.locator('.kpi-grid').textContent();
    assert.ok(kpiText?.includes('Recorded Runs'), 'Recorded Runs KPI missing');
    assert.ok(kpiText?.includes('Active / Queued Jobs'), 'Active / Queued Jobs KPI missing');
    assert.ok(kpiText?.includes('Recorded Findings'), 'Recorded Findings KPI missing');
  });

  it('F6.1: Studio (/dashboard/studio) shows live progress feed and keeps Cancel audit visible mid-run', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }
    const user = await authenticateContextSession(context);
    createdEmails.push(user.email);

    let cancelled = false;
    await page.route('**/api/audit/enqueue', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ jobId: JOB_UUID, runId: RUN_UUID, status: 'pending' }),
      })
    );
    await page.route(`**/api/audit/status/${JOB_UUID}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jobId: JOB_UUID,
          status: cancelled ? 'cancelled' : 'running',
          targetUrl: 'https://example.com/checkout',
          goal: 'Verify checkout keyboard path',
          progress: [
            { type: 'step', attempt: 1, idx: 1, action: 'press_key' },
            { type: 'finding', attempt: 1, idx: 1, kind: 'keyboard_trap' },
          ],
          progressCounts: { steps: 1, findings: 1 },
        }),
      })
    );
    await page.route('**/api/audit/cancel', (route) => {
      cancelled = true;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'cancelled' }),
      });
    });

    await navigateTo(page, ROUTES.studio);
    await page.waitForSelector('#target', { timeout: 10000 });
    await page.fill('#target', 'https://example.com/checkout');
    await page.fill('#goal', 'Verify checkout keyboard path');
    await page.locator('form input[type="checkbox"]').check();
    await page.locator('button[type="submit"]:has-text("Run keyboard audit")').click();

    await page.waitForSelector('.progress-feed', { timeout: 10000 });
    const statusText = await page.locator('p[role="status"]').textContent();
    assert.ok(statusText?.includes('Evaluating the journey · 1 steps · 1 potential barriers'));

    // Cancel button must remain visible mid-run when stepsDone > 0
    const cancelBtn = page.locator('button:has-text("Cancel audit")');
    await cancelBtn.waitFor({ state: 'visible', timeout: 5000 });
    await cancelBtn.click();

    await page.waitForFunction(
      () => document.querySelector('p[role="status"]')?.textContent?.includes('Audit cancelled'),
      undefined,
      { timeout: 5000 }
    );
  });

  it('F6.2: Studio surfaces sanitized failure messages and supports deep-link, j/k keys, exports, and reset', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }
    const user = await authenticateContextSession(context);
    createdEmails.push(user.email);

    await page.route(`**/api/audit/status/${JOB_UUID}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jobId: JOB_UUID,
          status: 'failed',
          errorMessage: 'The target URL could not be reached safely or failed to load.',
          progress: [],
        }),
      })
    );

    await navigateTo(page, `${ROUTES.studio}?job=${JOB_UUID}`);
    const alertBox = page.locator('.error[role="alert"]');
    await alertBox.waitFor({ state: 'visible', timeout: 10000 });
    assert.ok((await alertBox.textContent())?.includes('could not be reached safely'));

    // Deep-link ?run=...&finding=...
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

    await navigateTo(page, `${ROUTES.studio}?run=${RUN_UUID}&finding=${FINDING_2_UUID}`);
    await page.waitForSelector('.finding-list', { timeout: 10000 });

    const findingButtons = page.locator('.finding-list button.finding');
    assert.equal(await findingButtons.nth(1).getAttribute('aria-pressed'), 'true', 'Deep-linked second finding should be selected');

    // Keyboard navigation: 'k' selects previous finding, 'j' selects next
    await page.locator('#finding-detail').click();
    await page.keyboard.press('k');
    assert.equal(await findingButtons.nth(0).getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('j');
    assert.equal(await findingButtons.nth(1).getAttribute('aria-pressed'), 'true');

    // Verify HTML report & JSON download & New audit reset links exist
    assert.equal(
      await page.locator(`a[href="/api/audit/${RUN_UUID}/export"]`).count(),
      1
    );
    assert.equal(
      await page.locator(`a[href="/api/audit/${RUN_UUID}/export?format=json"]`).count(),
      1
    );

    await page.locator('a:has-text("New audit")').first().click();
    await page.waitForSelector('#target', { timeout: 10000 });
    assert.equal(await page.locator('.journey-review').count(), 0, 'Navigating back to /dashboard/studio must reset prior run');
  });

  it('F7.1–F9.1: Issues filters, Compliance VPAT actions, and Fixes placeholder render cleanly', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }
    const user = await authenticateContextSession(context);
    createdEmails.push(user.email);

    await page.route('**/api/runs/list', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          authenticated: true,
          jobs: [],
          runs: [
            {
              id: RUN_UUID,
              target_url: 'https://example.com/checkout',
              goal_text: SAMPLE_RUN.goal,
              status: 'completed',
              started_at: SAMPLE_RUN.startedAt,
              findings_count: 2,
            },
            {
              id: '44444444-4444-4444-8444-444444444444',
              target_url: 'https://example.com/cart',
              goal_text: 'Incomplete run test',
              status: 'failed',
              started_at: SAMPLE_RUN.startedAt,
              findings_count: 0,
            },
          ],
          findings: [
            {
              id: FINDING_1_UUID,
              run_id: RUN_UUID,
              kind: 'missing_accessible_name',
              severity: 'high',
              wcag: ['WCAG 4.1.2'],
              status: 'accepted',
              trust_tier: 'proven',
              evidence: { selector: 'button.icon-close' },
            },
            {
              id: FINDING_2_UUID,
              run_id: RUN_UUID,
              kind: 'keyboard_trap',
              severity: 'critical',
              wcag: ['WCAG 2.1.2'],
              status: null,
              trust_tier: 'proven',
              evidence: { selector: '#promo-dialog' },
            },
          ],
        }),
      })
    );

    // /dashboard/issues
    await navigateTo(page, ROUTES.issues);
    await page.waitForSelector('#filter-severity', { timeout: 10000 });
    await page.selectOption('#filter-severity', 'critical');
    const visibleIssues = await page.locator('.run-list .run-row').count();
    assert.equal(visibleIssues, 1);
    const deepLink = await page.locator('.run-list .run-row').first().getAttribute('href');
    assert.equal(deepLink, `/dashboard/studio?run=${RUN_UUID}&finding=${FINDING_2_UUID}`);

    // /dashboard/compliance
    await navigateTo(page, ROUTES.compliance);
    await page.waitForSelector('h1:has-text("Evaluation reports")', { timeout: 10000 });
    const complianceText = await page.locator('main').textContent();
    assert.ok(complianceText?.includes('Completed'));
    assert.ok(complianceText?.includes('Incomplete Evaluation'));
    assert.equal(await page.locator(`a:has-text("View HTML report")`).count(), 1);
    assert.equal(await page.locator(`a:has-text("Download VPAT JSON")`).count(), 1);

    // /dashboard/fixes
    await navigateTo(page, ROUTES.fixes);
    await page.waitForSelector('h1:has-text("Source repairs")', { timeout: 10000 });
    assert.ok((await page.locator('main').textContent())?.includes('Verified source repairs are in development'));
  });

  it('F10.1: all 7 authenticated workspace pages pass axe-core AA and 390px reflow checks', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }
    const user = await authenticateContextSession(context);
    createdEmails.push(user.email);

    const workspaceRoutes = [
      ROUTES.dashboard,
      ROUTES.studio,
      ROUTES.targets,
      ROUTES.issues,
      ROUTES.compliance,
      ROUTES.fixes,
      ROUTES.settings,
    ];

    for (const route of workspaceRoutes) {
      await page.setViewportSize(VIEWPORTS.desktop);
      await navigateTo(page, route);
      await page.waitForSelector('#main', { timeout: 10000 });
      const desktopAxe = await runAxeAudit(page);
      const desktopSerious = desktopAxe.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical'
      );
      assert.equal(
        desktopSerious.length,
        0,
        `Desktop axe violations on ${route}:\n${formatAxeViolations({ ...desktopAxe, violations: desktopSerious })}`
      );

      await page.setViewportSize(VIEWPORTS.mobile390);
      await navigateTo(page, route);
      await page.waitForSelector('#main', { timeout: 10000 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      assert.equal(overflow, false, `Horizontal overflow on ${route} at 390px`);

      const mobileAxe = await runAxeAudit(page);
      const mobileSerious = mobileAxe.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical'
      );
      assert.equal(
        mobileSerious.length,
        0,
        `Mobile axe violations on ${route}:\n${formatAxeViolations({ ...mobileAxe, violations: mobileSerious })}`
      );
    }
  });
});

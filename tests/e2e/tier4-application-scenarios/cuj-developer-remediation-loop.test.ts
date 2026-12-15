/**
 * BarrierLens - Tier 4 Real-World Application Scenario
 * CUJ 4: Developer Triage & Evidence Inspection Loop (cuj-developer-remediation-loop.test.ts)
 *
 * Exercises the live Next.js application:
 * /dashboard/issues (severity & triage filtering) ->
 * Deep-link to /dashboard/studio?run=...&finding=... ->
 * Step timeline cross-navigation + j/k keyboard navigation ->
 * TriageControl review persistence (aria-pressed) -> /dashboard/fixes gate.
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

const RUN_ID = '60606060-6060-4060-8060-606060606060';
const FINDING_1 = '70707070-7070-4070-8070-707070707071';
const FINDING_2 = '70707070-7070-4070-8070-707070707072';

const SAMPLE_RUN = {
  id: RUN_ID,
  targetUrl: 'https://example.com/account',
  goal: 'Update notification preferences using keyboard',
  persona: 'keyboard',
  status: 'completed',
  startedAt: '2026-12-12T11:00:00Z',
  finishedAt: '2026-12-12T11:00:09Z',
  taskSuccess: false,
  effortRatio: 2.2,
  steps: [
    {
      idx: 1,
      persona: 'keyboard',
      actionType: 'press_key',
      key: 'Tab',
      tier: 0,
      activeElementBefore: 'body',
      activeElementAfter: 'button.save-icon',
      timestamp: 1700000000000,
    },
    {
      idx: 2,
      persona: 'keyboard',
      actionType: 'press_key',
      key: 'Enter',
      tier: 0,
      activeElementBefore: 'button.save-icon',
      activeElementAfter: '#toast-banner',
      timestamp: 1700000001000,
    },
  ],
  findings: [
    {
      id: FINDING_1,
      runId: RUN_ID,
      stepIdx: 1,
      kind: 'missing_accessible_name',
      trustTier: 'proven',
      wcagRules: ['WCAG 4.1.2'],
      severity: 'high',
      severityScore: 7.4,
      title: 'Icon button lacks accessible name',
      summary: 'Save button uses SVG icon without aria-label.',
      selector: 'button.save-icon',
      evidence: { selector: 'button.save-icon' },
    },
    {
      id: FINDING_2,
      runId: RUN_ID,
      stepIdx: 2,
      kind: 'silent_dynamic_mutation',
      trustTier: 'proven',
      wcagRules: ['WCAG 4.1.3'],
      severity: 'critical',
      severityScore: 9.0,
      title: 'Unannounced status banner after save',
      summary: 'Status banner appears without aria-live or role=status.',
      selector: '#toast-banner',
      evidence: { selector: '#toast-banner' },
    },
  ],
};

describe('Tier 4: CUJ 4 - Developer Triage & Evidence Inspection Loop', () => {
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

  it('Filters findings on /dashboard/issues, deep-links into Studio, triages finding, and inspects /dashboard/fixes', async (t) => {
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
              id: RUN_ID,
              target_url: SAMPLE_RUN.targetUrl,
              goal_text: SAMPLE_RUN.goal,
              status: 'completed',
              started_at: SAMPLE_RUN.startedAt,
              findings_count: 2,
            },
          ],
          findings: [
            {
              id: FINDING_1,
              run_id: RUN_ID,
              kind: 'missing_accessible_name',
              severity: 'high',
              wcag: ['WCAG 4.1.2'],
              status: null,
              trust_tier: 'proven',
              evidence: { selector: 'button.save-icon' },
            },
            {
              id: FINDING_2,
              run_id: RUN_ID,
              kind: 'silent_dynamic_mutation',
              severity: 'critical',
              wcag: ['WCAG 4.1.3'],
              status: 'needs_review',
              trust_tier: 'proven',
              evidence: { selector: '#toast-banner' },
            },
          ],
        }),
      })
    );

    await page.route(`**/api/audit/${RUN_ID}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ run: SAMPLE_RUN, source: 'persisted_audit' }),
      })
    );

    const reviewsMap: Record<string, Array<{ label: string; created_at: string }>> = {
      [FINDING_1]: [],
      [FINDING_2]: [{ label: 'needs_review', created_at: '2026-12-12T11:01:00Z' }],
    };

    await page.route('**/api/findings/triage**', async (route) => {
      if (route.request().method() === 'POST') {
        const body = JSON.parse(route.request().postData() || '{}') as {
          findingId: string;
          label: string;
        };
        const entry = { label: body.label, created_at: new Date().toISOString() };
        reviewsMap[body.findingId] = [entry, ...(reviewsMap[body.findingId] || [])];
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ review: { id: 'rev_1', finding_id: body.findingId, ...entry } }),
        });
      }
      const u = new URL(route.request().url());
      const fid = u.searchParams.get('findingId') || '';
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ reviews: reviewsMap[fid] || [] }),
      });
    });

    // 1. Navigate to /dashboard/issues and filter by critical + needs_review
    await navigateTo(page, ROUTES.issues);
    await page.waitForSelector('#filter-severity', { timeout: 10000 });
    await page.selectOption('#filter-severity', 'critical');
    await page.selectOption('#filter-triage', 'needs_review');

    const filteredRow = page.locator('.run-list .run-row');
    assert.equal(await filteredRow.count(), 1);
    await filteredRow.first().click();

    // 2. Deep-linked to Studio with finding #2 selected
    await page.waitForURL(`**run=${RUN_ID}&finding=${FINDING_2}**`, { timeout: 10000 });
    await page.waitForSelector('#finding-detail h2:has-text("Unannounced status banner after save")', {
      timeout: 10000,
    });

    const needsReviewBtn = page.locator('section[aria-label="Review finding"] button:has-text("Needs review")');
    assert.equal(await needsReviewBtn.getAttribute('aria-pressed'), 'true');

    // 3. Click finding link from Step 1 in Journey timeline to jump to Finding #1
    await page.locator('.journey-steps button.step-finding:has-text("Icon button lacks accessible name")').click();
    await page.waitForSelector('#finding-detail h2:has-text("Icon button lacks accessible name")', {
      timeout: 5000,
    });

    // 4. Confirm Finding #1 via TriageControl
    const confirmBtn = page.locator('section[aria-label="Review finding"] button:has-text("Confirm finding")');
    await confirmBtn.click();
    assert.equal(await confirmBtn.getAttribute('aria-pressed'), 'true');

    // 5. Navigate to /dashboard/fixes
    await navigateTo(page, ROUTES.fixes);
    await page.waitForSelector('h1:has-text("Source repairs")', { timeout: 10000 });
  });
});

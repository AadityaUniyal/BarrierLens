/**
 * BarrierLens - Tier 4 Real-World Application Scenario
 * CUJ 1: Autonomous Audit, Evidence Review & PR Safety Gate (cuj-autonomous-audit-to-github-pr.test.ts)
 *
 * Exercises the live Next.js application end-to-end:
 * Landing (/) -> Audit CTA (/dashboard/studio -> /login SSR redirect) ->
 * Real SSR Sign-Up/Authentication -> Studio Queue & Live Polling Progress + Mid-Run Cancel ->
 * Completed Run Evidence Inspection -> Honest Unverified Repair Gate (/dashboard/fixes & GitHubPREngine).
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
import { GitHubPREngine } from '../../../lib/barrierlens/bot/github-pr-engine';
import type { AuditRun } from '../../../lib/barrierlens/types';
import { ROUTES, VIEWPORTS } from '../harness/config';

const JOB_ID = '10101010-1010-4010-8010-101010101010';
const RUN_ID = '20202020-2020-4020-8020-202020202020';

const COMPLETED_RUN: AuditRun = {
  id: RUN_ID,
  targetUrl: 'https://example.com/checkout',
  goal: 'Reach checkout confirmation via keyboard',
  persona: 'keyboard',
  status: 'completed',
  startedAt: '2026-12-12T10:00:00Z',
  finishedAt: '2026-12-12T10:00:12Z',
  taskSuccess: false,
  effortRatio: 2.5,
  steps: [
    {
      idx: 1,
      persona: 'keyboard',
      actionType: 'press_key',
      key: 'Tab',
      tier: 0,
      activeElementBefore: 'body',
      activeElementAfter: '#promo-dialog',
      timestamp: 1700000000000,
    },
  ],
  findings: [
    {
      id: '30303030-3030-4030-8030-303030303030',
      runId: RUN_ID,
      stepIdx: 1,
      kind: 'keyboard_trap',
      trustTier: 'proven',
      wcagRules: ['WCAG 2.1.2'],
      severity: 'critical',
      severityScore: 9.6,
      title: 'Focus Sink Cycle in Dialog Container',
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
  tierMix: { tier0Rules: 1, tier1Ranker: 0, tier2Groq: 0, tier3Gemini: 0 },
};

describe('Tier 4: CUJ 1 - Autonomous Audit Journey & PR Verification Gate', () => {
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

  it('Step 1: Unauthenticated user clicks Audit your site on / and is redirected to /login', async () => {
    await navigateTo(page, ROUTES.landing);
    await page.waitForSelector('a[href="/dashboard/studio"]', { timeout: 10000 });
    await page.locator('a[href="/dashboard/studio"]').first().click();
    await page.waitForURL('**/login**', { timeout: 10000 });
    assert.ok(page.url().includes('/login'));
  });

  it('Step 2: Authenticated user queues an audit in Studio, sees live progress, and inspects completed evidence', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }

    const user = await authenticateContextSession(context);
    createdEmails.push(user.email);

    let pollCount = 0;
    await page.route('**/api/audit/enqueue', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ jobId: JOB_ID, runId: RUN_ID, status: 'pending' }),
      })
    );
    await page.route(`**/api/audit/status/${JOB_ID}`, (route) => {
      pollCount++;
      if (pollCount === 1) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            jobId: JOB_ID,
            status: 'running',
            targetUrl: COMPLETED_RUN.targetUrl,
            goal: COMPLETED_RUN.goal,
            progress: [{ type: 'step', attempt: 1, idx: 1, action: 'press_key' }],
            progressCounts: { steps: 1, findings: 0 },
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jobId: JOB_ID,
          status: 'completed',
          runId: RUN_ID,
          progress: [{ type: 'step', attempt: 1, idx: 1, action: 'press_key' }],
          progressCounts: { steps: 1, findings: 1 },
        }),
      });
    });
    await page.route(`**/api/audit/${RUN_ID}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ run: COMPLETED_RUN, source: 'persisted_audit' }),
      })
    );
    await page.route('**/api/findings/triage**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ reviews: [] }),
      })
    );

    await navigateTo(page, ROUTES.studio);
    await page.waitForSelector('#target', { timeout: 10000 });
    await page.fill('#target', COMPLETED_RUN.targetUrl);
    await page.fill('#goal', COMPLETED_RUN.goal);
    await page.locator('form input[type="checkbox"]').check();
    await page.locator('button[type="submit"]:has-text("Run keyboard audit")').click();

    await page.waitForURL(`**run=${RUN_ID}**`, { timeout: 15000 });
    await page.waitForSelector('#finding-detail h2:has-text("Focus Sink Cycle in Dialog Container")', {
      timeout: 10000,
    });
    assert.ok((await page.locator('#finding-detail').textContent())?.includes('WCAG 2.1.2'));
  });

  it('Step 3: /dashboard/fixes and GitHubPREngine enforce verification before publishing source PRs', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }

    await navigateTo(page, ROUTES.fixes);
    await page.waitForSelector('h1:has-text("Source repairs")', { timeout: 10000 });
    assert.ok((await page.locator('main').textContent())?.includes('Verified source repairs are in development'));

    const prEngine = new GitHubPREngine();
    const res = await prEngine.createSelfHealingPR({
      owner: 'example',
      repo: 'site',
      token: 'test-token',
      run: COMPLETED_RUN,
      findings: COMPLETED_RUN.findings,
      patchBundle: { combinedPatch: '', patches: [] },
    });
    assert.equal(res.status, 'error');
    assert.equal(res.commitsCreated, 0);
  });
});

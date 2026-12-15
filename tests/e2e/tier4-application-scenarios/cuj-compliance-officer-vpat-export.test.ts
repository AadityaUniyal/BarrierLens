/**
 * BarrierLens - Tier 4 Real-World Application Scenario
 * CUJ 2: Compliance Officer VPAT 2.5 Export (cuj-compliance-officer-vpat-export.test.ts)
 *
 * Exercises the live Next.js application:
 * Sign up SSR session -> /dashboard/compliance -> inspect completed vs incomplete runs ->
 * verify VPAT 2.5 HTML & JSON export actions -> verify truthful 404 on nonexistent run UUID.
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
import { VPATGenerator } from '../../../lib/barrierlens/compliance/vpat-generator';
import type { AuditRun } from '../../../lib/barrierlens/types';
import { BASE_URL, ROUTES, VIEWPORTS } from '../harness/config';

const COMPLETE_RUN_ID = '40404040-4040-4040-8040-404040404040';
const FAILED_RUN_ID = '50505050-5050-4050-8050-505050505050';
const MISSING_RUN_ID = '99999999-9999-4999-8999-999999999999';

describe('Tier 4: CUJ 2 - Compliance Officer VPAT Export Journey', () => {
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

  it('Step 1: Authenticated Compliance Officer inspects completed and incomplete evaluations on /dashboard/compliance', async (t) => {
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
              id: COMPLETE_RUN_ID,
              target_url: 'https://example.com/checkout',
              target_name: 'Checkout Prod',
              target_environment: 'production',
              goal_text: 'Complete checkout via keyboard',
              status: 'completed',
              started_at: '2026-12-12T09:00:00Z',
              findings_count: 1,
            },
            {
              id: FAILED_RUN_ID,
              target_url: 'https://example.com/admin',
              goal_text: 'Inspect admin console',
              status: 'failed',
              started_at: '2026-12-12T08:30:00Z',
              findings_count: 0,
            },
          ],
          findings: [],
        }),
      })
    );

    await navigateTo(page, ROUTES.compliance);
    await page.waitForSelector('h1:has-text("Evaluation reports")', { timeout: 10000 });

    const rows = page.locator('.run-list .run-row');
    assert.equal(await rows.count(), 2);

    const completeRowText = await rows.nth(0).textContent();
    assert.ok(completeRowText?.includes('Completed'));
    assert.ok(completeRowText?.includes('1 finding'));
    assert.equal(await rows.nth(0).locator(`a[href="/api/audit/${COMPLETE_RUN_ID}/export"]`).count(), 1);
    assert.equal(await rows.nth(0).locator(`a[href="/api/audit/${COMPLETE_RUN_ID}/export?format=json"]`).count(), 1);

    const failedRowText = await rows.nth(1).textContent();
    assert.ok(failedRowText?.includes('Incomplete Evaluation'));
    assert.equal(await rows.nth(1).locator('a:has-text("Inspect run")').count(), 1);
  });

  it('Step 2: VPATGenerator maps canonical FindingKinds and HTML escapes target input', () => {
    const run: AuditRun = {
      id: COMPLETE_RUN_ID,
      targetUrl: 'https://example.com/checkout?q=<script>alert(1)</script>',
      goal: 'Complete checkout',
      persona: 'keyboard',
      status: 'completed',
      startedAt: '2026-12-12T09:00:00Z',
      finishedAt: '2026-12-12T09:00:15Z',
      taskSuccess: false,
      effortRatio: 2.0,
      steps: [],
      findings: [
        {
          id: 'f1',
          runId: COMPLETE_RUN_ID,
          stepIdx: 1,
          kind: 'unreachable_interactive',
          trustTier: 'proven',
          wcagRules: ['WCAG 2.1.1'],
          severity: 'critical',
          severityScore: 9.2,
          title: 'Unreachable Continue Button',
          summary: 'Button has tabindex=-1',
          evidence: { selector: '#continue' },
        },
      ],
      tierMix: { tier0Rules: 1, tier1Ranker: 0, tier2Groq: 0, tier3Gemini: 0 },
    };

    const generator = new VPATGenerator();
    const bundle = generator.generateVPATBundle(run, run.findings);
    assert.equal(bundle.conformanceSummary.overallStatus, 'Remediation Required');
    assert.equal(bundle.conformanceSummary.supportsCount, 0);
    assert.match(bundle.cryptographicSignature, /^[0-9a-f]{64}$/);

    const html = generator.generatePrintableHTML(bundle, run);
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('&lt;script&gt;'));
  });

  it('Step 3: /api/audit/[id]/export returns truthful 404 on missing run UUID when authenticated', async (t) => {
    if (!dbReady) {
      t.skip('Database unavailable in this environment');
      return;
    }

    const cookies = await context.cookies(BASE_URL);
    const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ');

    const missingRes = await fetch(`${BASE_URL}${ROUTES.api.auditExport(MISSING_RUN_ID)}`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(missingRes.status, 404);
  });
});

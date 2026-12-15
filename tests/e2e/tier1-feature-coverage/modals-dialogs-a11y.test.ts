/**
 * BarrierLens - Tier 1: Login Form, Inline Confirmations, Triage & Accessibility Coverage
 *
 * Tests real interactive controls and accessibility contracts:
 * - /login sign-in/sign-up toggle, password visibility toggle, aria-describedby, axe-core
 * - Accessible inline confirmations on SavedTargets & Settings (API Keys + Webhooks) without window.confirm()
 * - TriageControl aria-pressed state & status announcements
 * - Skip link & visible focus outlines
 */

import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Page, BrowserContext } from 'playwright';

import { ensureServerRunning, stopServer } from '../harness/server-fixture';
import { createPage, closeBrowser, navigateTo } from '../harness/browser-fixture';
import { runAxeAudit, formatAxeViolations } from '../harness/a11y-helpers';
import {
  authenticateContextSession,
  cleanupTestUsersByEmail,
  isDatabaseReady,
} from '../harness/auth-helper';
import { ROUTES, VIEWPORTS } from '../harness/config';

describe('Tier 1 Part A - Forms, Inline Confirmations & Accessibility Coverage', () => {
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

  describe('Feature 13: Login Page Accessibility & Controls (/login)', () => {
    it('F13.1: /login supports sign-up toggle, password show/hide toggle, and passes axe-core at desktop & mobile', async () => {
      await navigateTo(page, ROUTES.login);
      await page.waitForSelector('h1:has-text("Welcome back.")', { timeout: 10000 });

      const passwordInput = page.locator('#password');
      assert.equal(await passwordInput.getAttribute('aria-describedby'), 'password-hint');
      assert.equal(await passwordInput.getAttribute('type'), 'password');

      const togglePassBtn = page.locator('button[aria-label="Show password"]');
      assert.equal(await togglePassBtn.getAttribute('aria-pressed'), 'false');
      await togglePassBtn.click();
      assert.equal(await passwordInput.getAttribute('type'), 'text');
      const hidePassBtn = page.locator('button[aria-label="Hide password"]');
      assert.equal(await hidePassBtn.getAttribute('aria-pressed'), 'true');

      const modeToggle = page.locator('button.text-link[type="button"]');
      await modeToggle.click();
      await page.waitForSelector('h1:has-text("Start with a fresh perspective.")', { timeout: 5000 });
      assert.equal(await page.locator('#name').count(), 1);

      for (const vp of [VIEWPORTS.desktop, VIEWPORTS.mobile390]) {
        await page.setViewportSize(vp);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        assert.equal(overflow, false, `/login overflowed at ${vp.width}px`);

        const axe = await runAxeAudit(page);
        const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        assert.equal(serious.length, 0, formatAxeViolations({ ...axe, violations: serious }));
      }
    });

    it('F13.2: skip link on landing page moves focus cleanly into #main', async () => {
      await navigateTo(page, ROUTES.landing);
      await page.keyboard.press('Tab');
      const isSkipFocused = await page.evaluate(() =>
        document.activeElement?.classList.contains('skip-link')
      );
      assert.equal(isSkipFocused, true, 'First Tab stop should focus skip link');
      const href = await page.locator('.skip-link').getAttribute('href');
      assert.equal(href, '#main');
    });
  });

  describe('Feature 14: Accessible Inline Confirmations (No window.confirm)', () => {
    it('F14.1: SavedTargets uses accessible inline confirmation with focus management and never calls window.confirm()', async (t) => {
      if (!dbReady) {
        t.skip('Database unavailable in this environment');
        return;
      }
      const user = await authenticateContextSession(context);
      createdEmails.push(user.email);

      let confirmCalled = false;
      await page.exposeFunction('__recordNativeConfirm', () => {
        confirmCalled = true;
      });
      await page.addInitScript(() => {
        window.confirm = () => {
          (window as any).__recordNativeConfirm();
          return true;
        };
      });

      const targetId = '55555555-5555-4555-8555-555555555555';
      await page.route('**/api/websites**', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            targets: [
              {
                id: targetId,
                name: 'Staging Store',
                origin: 'https://staging.example.com',
                environment: 'staging',
                verified_at: null,
              },
            ],
          }),
        })
      );

      await navigateTo(page, ROUTES.targets);
      const removeBtn = page.locator('button:has-text("Remove")').first();
      await removeBtn.waitFor({ state: 'visible', timeout: 10000 });
      await removeBtn.click();

      assert.equal(confirmCalled, false, 'window.confirm() must not be called');
      const confirmRegion = page.locator('.confirm-inline[role="region"]');
      await confirmRegion.waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await removeBtn.getAttribute('aria-expanded'), 'true');

      await page.waitForFunction(
        () => document.activeElement?.textContent?.trim() === 'Cancel',
        undefined,
        { timeout: 3000 }
      );

      await confirmRegion.locator('button:has-text("Cancel")').click();
      await confirmRegion.waitFor({ state: 'hidden', timeout: 5000 });
      await page.waitForFunction(
        () => document.activeElement?.textContent?.trim() === 'Remove',
        undefined,
        { timeout: 3000 }
      );
    });

    it('F14.2: Settings API key & webhook removal use inline confirmation with scope checkboxes & copy buttons', async (t) => {
      if (!dbReady) {
        t.skip('Database unavailable in this environment');
        return;
      }
      const user = await authenticateContextSession(context);
      createdEmails.push(user.email);

      let confirmCalled = false;
      await page.exposeFunction('__recordSettingsConfirm', () => {
        confirmCalled = true;
      });
      await page.addInitScript(() => {
        window.confirm = () => {
          (window as any).__recordSettingsConfirm();
          return true;
        };
      });

      const keyId = '66666666-6666-4666-8666-666666666666';
      const hookId = '77777777-7777-4777-8777-777777777777';

      await page.route('**/api/integrations/api-keys**', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            keys: [
              {
                id: keyId,
                name: 'CI Read Key',
                key_prefix: 'bl_live_abcd',
                scopes: ['audits:read'],
                rate_limit_per_min: 120,
                created_at: new Date().toISOString(),
              },
            ],
          }),
        })
      );
      await page.route('**/api/integrations/webhooks**', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            webhooks: [
              {
                id: hookId,
                url: 'https://example.com/hook',
                events: ['audit.completed'],
                active: true,
                last_status: 200,
                last_dispatched_at: null,
              },
            ],
          }),
        })
      );

      await navigateTo(page, ROUTES.settings);
      await page.waitForSelector('fieldset.scope-group', { timeout: 10000 });
      assert.equal(await page.locator('fieldset.scope-group input[type="checkbox"]').count(), 2);

      const revokeBtn = page.locator('button:has-text("Revoke")').first();
      await revokeBtn.click();
      assert.equal(confirmCalled, false);
      const revokeRegion = page.locator('.confirm-inline[aria-label*="Confirm revoking"]');
      await revokeRegion.waitFor({ state: 'visible', timeout: 5000 });
      await revokeRegion.locator('button:has-text("Cancel")').click();

      const removeHookBtn = page.locator('button:has-text("Remove")').first();
      await removeHookBtn.click();
      assert.equal(confirmCalled, false);
      const hookRegion = page.locator('.confirm-inline[aria-label*="Confirm removing webhook"]');
      await hookRegion.waitFor({ state: 'visible', timeout: 5000 });
      await hookRegion.locator('button:has-text("Cancel")').click();
    });
  });

  describe('Feature 15: TriageControl aria-pressed Persistence', () => {
    it('F15.1: TriageControl sets aria-pressed="true" on selected review label', async (t) => {
      if (!dbReady) {
        t.skip('Database unavailable in this environment');
        return;
      }
      const user = await authenticateContextSession(context);
      createdEmails.push(user.email);

      const runId = '88888888-8888-4888-8888-888888888888';
      const findingId = '99999999-9999-4999-8999-999999999999';

      await page.route(`**/api/audit/${runId}`, (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            run: {
              id: runId,
              targetUrl: 'https://example.com',
              goal: 'Test triage',
              persona: 'keyboard',
              status: 'completed',
              startedAt: new Date().toISOString(),
              finishedAt: new Date().toISOString(),
              taskSuccess: false,
              effortRatio: 1.5,
              steps: [],
              findings: [
                {
                  id: findingId,
                  runId,
                  stepIdx: 1,
                  kind: 'keyboard_trap',
                  trustTier: 'proven',
                  wcagRules: ['WCAG 2.1.2'],
                  severity: 'critical',
                  severityScore: 9.2,
                  title: 'Keyboard trap',
                  summary: 'Trap summary',
                  evidence: { selector: '#modal' },
                },
              ],
            },
          }),
        })
      );
      await page.route('**/api/findings/triage**', async (route) => {
        if (route.request().method() === 'POST') {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              review: { id: 'rev_1', finding_id: findingId, label: 'accepted', created_at: new Date().toISOString() },
            }),
          });
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ reviews: [] }),
        });
      });

      await navigateTo(page, `${ROUTES.studio}?run=${runId}`);
      const confirmBtn = page.locator('section[aria-label="Review finding"] button:has-text("Confirm finding")');
      await confirmBtn.waitFor({ state: 'visible', timeout: 10000 });
      assert.equal(await confirmBtn.getAttribute('aria-pressed'), 'false');

      await confirmBtn.click();
      await page.waitForFunction(
        () => document.querySelector('section[aria-label="Review finding"] p[role="status"]')?.textContent?.includes('Saved: Confirm finding'),
        undefined,
        { timeout: 5000 }
      );
      assert.equal(await confirmBtn.getAttribute('aria-pressed'), 'true');
    });
  });
});

/**
 * BarrierLens - Tier 1: Modals, Dialogs & Accessibility Feature Coverage
 *
 * Tests AuthModal, CommandPalette, hotkey guarding, and built-in WCAG fixtures.
 */

import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Page, BrowserContext } from 'playwright';

import { ensureServerRunning } from '../harness/server-fixture';
import { createPage, closeBrowser, navigateTo } from '../harness/browser-fixture';
import { VIEWPORTS } from '../harness/config';

const MOCK_SESSION = {
  user: { id: 'usr_e2e_1', name: 'E2E Auditor', email: 'auditor@barrierlens.ai' },
  session: { id: 'sess_e2e_1', expiresAt: new Date(Date.now() + 3600_000).toISOString() },
};

describe('Tier 1 Part A - Modals, Dialogs & Accessibility Feature Coverage', () => {
  let page: Page;
  let context: BrowserContext;

  before(async () => {
    await ensureServerRunning({ timeoutMs: 60000 });
  });

  after(async () => {
    await closeBrowser();
    setTimeout(() => {
      process.exit(0);
    }, 100).unref();
  });

  beforeEach(async () => {
    const pageObj = await createPage({ viewport: VIEWPORTS.desktop });
    page = pageObj.page;
    context = pageObj.context;

    await page.route('**/api/auth/get-session', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SESSION) })
    );
  });

  afterEach(async () => {
    await context.close().catch(() => {});
  });

  describe('Feature 13: AuthModal Accessibility & Escape Dismissal', () => {
    it('F13.1: opens AuthModal from landing page Sign In button with aria-modal="true"', async () => {
      await page.route('**/api/auth/get-session', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(null) })
      );
      await navigateTo(page, '/');
      await page.locator('header button:has-text("Sign In")').click();

      const dialog = page.locator('[role="dialog"][aria-modal="true"]');
      await dialog.waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await dialog.count(), 1, 'AuthModal should have role="dialog" and aria-modal="true"');

      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden', timeout: 5000 });
    });
  });

  describe('Feature 14: Command Palette & Hotkey Guarding', () => {
    it('F14.1: opens CommandPalette, filters commands, and closes on Escape', async () => {
      await navigateTo(page, '/dashboard');
      await page.waitForSelector('nav[aria-label="Dashboard sections"]', { timeout: 10000 });

      await page.locator('button[aria-label="Open command palette"]').click();
      const palette = page.locator('[role="dialog"][aria-label="Command Palette"]');
      await palette.waitFor({ state: 'visible', timeout: 5000 });

      await palette.locator('input').fill('Fixes');
      const fixesOption = palette.locator('button:has-text("Fixes")');
      assert.ok((await fixesOption.count()) >= 1, 'CommandPalette should filter to Fixes');

      await page.keyboard.press('Escape');
      await palette.waitFor({ state: 'hidden', timeout: 5000 });
    });

    it('F14.2: numeric tab hotkeys (1-6) are guarded while typing inside an input', async () => {
      await navigateTo(page, '/dashboard');
      const quickUrl = page.locator('#quick-url');
      await quickUrl.waitFor({ state: 'visible', timeout: 10000 });
      await quickUrl.click();
      await page.keyboard.type('2');

      await page.waitForTimeout(200);
      assert.ok(!page.url().includes('/dashboard/studio'), 'Pressing 2 inside an input must not trigger tab navigation');
    });
  });

  describe('Feature 15: Built-in Benchmark & Fixture Routes', () => {
    it('F15.1: /benchmark and /fixtures/keyboard-trap render without errors', async () => {
      await navigateTo(page, '/benchmark');
      const benchH1 = await page.locator('h1').first().textContent();
      assert.ok(benchH1 && benchH1.length > 0, '/benchmark should render an h1');

      await navigateTo(page, '/fixtures/keyboard-trap');
      const trapText = await page.locator('body').textContent();
      assert.ok(trapText && trapText.length > 0, '/fixtures/keyboard-trap should render');
    });
  });
});

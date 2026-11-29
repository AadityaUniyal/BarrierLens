/**
 * BarrierLens - Tier 1: UI Navigation & Shell E2E Coverage
 *
 * Tests the clean LandingPage (/), auth enforcement on /dashboard, and 6-tab App Router navigation.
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

describe('Tier 1 Part A - UI Navigation & Shell Feature Coverage', () => {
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
  });

  afterEach(async () => {
    await context.close().catch(() => {});
  });

  describe('Feature 1: Focused Public Landing View (/)', () => {
    it('F1.1: renders hero headline, value proposition, and engine summary', async () => {
      await navigateTo(page, '/');
      await page.waitForSelector('h1', { timeout: 10000 });

      const headingText = await page.locator('h1').textContent();
      assert.ok(headingText?.includes('Prove what locks them out'), 'Hero headline missing');
      assert.ok(headingText?.includes('Fix it before you ship'), 'Hero sub-headline missing');

      const badgeText = await page.locator('text=Tarjan SCC').first().textContent();
      assert.ok(badgeText?.includes('Tarjan SCC'), 'Engine badge missing');
    });

    it('F1.2: renders Interactive Proof Simulator with switchable tabs and live trap test', async () => {
      await navigateTo(page, '/');
      await page.waitForSelector('#proof-cockpit', { timeout: 10000 });

      const keyboardTab = page.locator('button:has-text("Keyboard Path")');
      const diffTab = page.locator('button:has-text("Code Fix PR")');
      const voiceTab = page.locator('button:has-text("Voice Transcript")');
      const scoreTab = page.locator('button:has-text("Compliance Score")');

      assert.equal(await keyboardTab.count(), 1, 'Keyboard Path tab missing');
      assert.equal(await diffTab.count(), 1, 'Code Fix PR tab missing');
      assert.equal(await voiceTab.count(), 1, 'Voice Transcript tab missing');
      assert.equal(await scoreTab.count(), 1, 'Compliance Score tab missing');

      await page.locator('button:has-text("Press Escape")').click();
      await page.waitForSelector('text=TRAP PROVEN', { timeout: 5000 });

      await diffTab.click();
      await page.waitForTimeout(150);
      const activeText = await page.locator('#proof-cockpit').textContent();
      assert.ok(activeText && activeText.includes('CheckoutModal.tsx'), 'Code Fix PR diff should render');
    });

    it('F1.3: renders clean primary navigation anchors (#how-it-works, #proof-cockpit, #benchmarks)', async () => {
      await navigateTo(page, '/');
      for (const href of ['#how-it-works', '#proof-cockpit', '#benchmarks']) {
        const count = await page.locator(`header nav a[href="${href}"]`).count();
        assert.equal(count, 1, `Header nav anchor ${href} missing`);
      }
    });

    it('F1.4: unauthenticated /dashboard visit redirects to /login', async () => {
      await page.route('**/api/auth/get-session', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(null) })
      );
      await navigateTo(page, '/dashboard');
      await page.waitForURL('**/login**', { timeout: 10000 });
      assert.ok(page.url().includes('/login'), 'Unauthenticated user should redirect to /login');
    });
  });

  describe('Feature 2: Authenticated Dashboard Shell & 6-Tab Navigation', () => {
    beforeEach(async () => {
      await page.route('**/api/auth/get-session', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SESSION) })
      );
    });

    it('F2.1: renders all 6 dashboard navigation tabs when authenticated', async () => {
      await navigateTo(page, '/dashboard');
      await page.waitForSelector('nav[aria-label="Dashboard sections"]', { timeout: 10000 });

      const expectedTabs = [
        '/dashboard',
        '/dashboard/studio',
        '/dashboard/issues',
        '/dashboard/fixes',
        '/dashboard/sites',
        '/dashboard/settings',
      ];
      for (const href of expectedTabs) {
        const count = await page.locator(`nav[aria-label="Dashboard sections"] a[href="${href}"]`).count();
        assert.equal(count, 1, `Dashboard tab ${href} missing`);
      }
    });

    it('F2.2: navigates cleanly across dashboard subroutes', async () => {
      await navigateTo(page, '/dashboard');
      await page.locator('nav[aria-label="Dashboard sections"] a[href="/dashboard/studio"]').click();
      await page.waitForURL('**/dashboard/studio', { timeout: 10000 });

      await page.locator('nav[aria-label="Dashboard sections"] a[href="/dashboard/issues"]').click();
      await page.waitForURL('**/dashboard/issues', { timeout: 10000 });
      assert.ok(page.url().includes('/dashboard/issues'));
    });

    it('F2.3: adapts cleanly to mobile viewport without horizontal overflow', async () => {
      await page.setViewportSize(VIEWPORTS.mobile);
      await navigateTo(page, '/');
      await page.waitForSelector('h1', { timeout: 10000 });

      const overflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > window.innerWidth + 4;
      });
      assert.equal(overflow, false, 'Landing page should not overflow horizontally on mobile');
    });
  });
});

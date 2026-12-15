/**
 * BarrierLens - Tier 1: UI Navigation & Shell E2E Coverage
 *
 * Tests the real public LandingPage (/), SSR auth redirects on /dashboard/*,
 * authenticated WorkspaceShell navigation, mobile drawer (aria-expanded, Escape, focus return),
 * horizontal reflow at 390px and 320px, reduced-motion, and @axe-core/playwright WCAG AA checks.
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

describe('Tier 1 Part A - UI Navigation & Shell Feature Coverage', () => {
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

  describe('Feature 1: Focused Public Landing View (/) & Unauthenticated SSR Redirects', () => {
    it('F1.1: renders hero headline, navigation links, and JourneyDemo controls', async () => {
      await navigateTo(page, ROUTES.landing);
      await page.waitForSelector('h1', { timeout: 10000 });

      const headingText = await page.locator('h1').textContent();
      assert.ok(headingText?.includes('Make every'), 'Hero headline missing');
      assert.ok(headingText?.includes('next step'), 'Hero emphasis missing');

      assert.equal(await page.locator('header nav a[href="#workflow"]').count(), 1);
      assert.equal(await page.locator('header nav a[href="#evidence"]').count(), 1);
      assert.equal(await page.locator('header nav a[href="/dashboard"]').count(), 1);
      assert.equal(await page.locator('a[href="/dashboard/studio"]').count(), 2);
    });

    it('F1.2: JourneyDemo (#demo) steps through keyboard barrier and correction toggle', async () => {
      await navigateTo(page, ROUTES.landing);
      await page.waitForSelector('#demo', { timeout: 10000 });

      const nextBtn = page.locator('#demo button:has-text("Next step")');
      const toggleBtn = page.locator('#demo button:has-text("Show correction")');

      await nextBtn.click();
      await nextBtn.click();
      await nextBtn.click();
      const barrierCaption = await page.locator('#demo .demo-caption').textContent();
      assert.ok(
        barrierCaption?.includes('Focus returned to Email'),
        `Expected barrier explanation at step 4, got: ${barrierCaption}`
      );

      await toggleBtn.click();
      const pressed = await page.locator('#demo button:has-text("Show barrier")').getAttribute('aria-pressed');
      assert.equal(pressed, 'true');

      for (let i = 0; i < 3; i++) {
        await page.locator('#demo button:has-text("Next step")').click();
      }
      const fixedCaption = await page.locator('#demo .demo-caption').textContent();
      assert.ok(
        fixedCaption?.includes('reaches the order summary'),
        `Expected corrected completion caption, got: ${fixedCaption}`
      );
    });

    it('F1.3: unauthenticated /dashboard/* visits redirect cleanly to /login via SSR', async () => {
      for (const route of [
        ROUTES.dashboard,
        ROUTES.studio,
        ROUTES.targets,
        ROUTES.issues,
        ROUTES.compliance,
        ROUTES.fixes,
        ROUTES.settings,
      ]) {
        await navigateTo(page, route);
        await page.waitForURL('**/login**', { timeout: 10000 });
        assert.ok(page.url().includes('/login'), `Expected ${route} to redirect to /login`);
      }
    });

    it('F1.4: landing page has zero serious/critical axe violations and zero overflow at desktop and mobile', async () => {
      await page.setViewportSize(VIEWPORTS.desktop);
      await navigateTo(page, ROUTES.landing);
      const desktopAxe = await runAxeAudit(page);
      const desktopSerious = desktopAxe.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical'
      );
      assert.equal(desktopSerious.length, 0, formatAxeViolations({ ...desktopAxe, violations: desktopSerious }));

      for (const vp of [VIEWPORTS.mobile390, VIEWPORTS.mobile320]) {
        await page.setViewportSize(vp);
        await navigateTo(page, ROUTES.landing);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        assert.equal(overflow, false, `Landing page overflowed horizontally at ${vp.width}px`);

        const mobileAxe = await runAxeAudit(page);
        const mobileSerious = mobileAxe.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical'
        );
        assert.equal(
          mobileSerious.length,
          0,
          formatAxeViolations({ ...mobileAxe, violations: mobileSerious })
        );
      }
    });
  });

  describe('Feature 2: Authenticated SSR Workspace Shell, Mobile Drawer & Reduced Motion', () => {
    it('F2.1: renders signed-in user identity and all 6 workspace navigation destinations', async (t) => {
      if (!dbReady) {
        t.skip('Database unavailable in this environment');
        return;
      }

      const user = await authenticateContextSession(context);
      createdEmails.push(user.email);

      await navigateTo(page, ROUTES.dashboard);
      await page.waitForSelector('nav[aria-label="Workspace navigation"]', { timeout: 10000 });

      const topText = await page.locator('.workspace-top').textContent();
      assert.ok(topText?.includes(user.name), 'Workspace top bar should display signed-in user name');
      assert.ok(topText?.includes(user.email), 'Workspace top bar should display signed-in user email');

      const expectedTabs = [
        ROUTES.dashboard,
        ROUTES.studio,
        ROUTES.targets,
        ROUTES.issues,
        ROUTES.compliance,
        ROUTES.settings,
      ];
      for (const href of expectedTabs) {
        const link = page.locator(`.sidebar-desktop-nav a[href="${href}"]`);
        assert.equal(await link.count(), 1, `Workspace nav link ${href} missing`);
      }

      const overviewCurrent = await page
        .locator(`.sidebar-desktop-nav a[href="${ROUTES.dashboard}"]`)
        .getAttribute('aria-current');
      assert.equal(overviewCurrent, 'page');
    });

    it('F2.2: navigates cleanly across all workspace subroutes', async (t) => {
      if (!dbReady) {
        t.skip('Database unavailable in this environment');
        return;
      }

      const user = await authenticateContextSession(context);
      createdEmails.push(user.email);

      await navigateTo(page, ROUTES.dashboard);
      await page.waitForSelector('.sidebar-desktop-nav', { timeout: 10000 });

      for (const href of [ROUTES.studio, ROUTES.targets, ROUTES.issues, ROUTES.compliance, ROUTES.settings]) {
        await page.locator(`.sidebar-desktop-nav a[href="${href}"]`).click();
        await page.waitForURL(`**${href}**`, { timeout: 10000 });
        const currentAttr = await page
          .locator(`.sidebar-desktop-nav a[href="${href}"]`)
          .getAttribute('aria-current');
        assert.equal(currentAttr, 'page', `Active link ${href} should set aria-current="page"`);
      }

      await navigateTo(page, ROUTES.fixes);
      await page.waitForSelector('h1:has-text("Source repairs")', { timeout: 10000 });
    });

    it('F2.3: mobile drawer opens/closes with aria-expanded, Escape, and focus restoration without overflow', async (t) => {
      if (!dbReady) {
        t.skip('Database unavailable in this environment');
        return;
      }

      const user = await authenticateContextSession(context);
      createdEmails.push(user.email);

      for (const vp of [VIEWPORTS.mobile390, VIEWPORTS.mobile320]) {
        await page.setViewportSize(vp);
        await navigateTo(page, ROUTES.dashboard);
        const toggle = page.locator('.mobile-nav-toggle');
        await toggle.waitFor({ state: 'visible', timeout: 10000 });

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        assert.equal(overflow, false, `Workspace overflowed horizontally at ${vp.width}px`);
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false');

        await toggle.click();
        assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
        const drawer = page.locator('#workspace-mobile-drawer');
        await drawer.waitFor({ state: 'visible', timeout: 5000 });

        const focusedHref = await page.evaluate(() =>
          document.activeElement?.getAttribute('href')
        );
        assert.equal(focusedHref, ROUTES.dashboard, 'Opening mobile drawer should focus first link');

        await page.keyboard.press('Escape');
        await drawer.waitFor({ state: 'hidden', timeout: 5000 });
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false');

        const focusReturnedToToggle = await page.evaluate(() =>
          document.activeElement?.classList.contains('mobile-nav-toggle')
        );
        assert.equal(focusReturnedToToggle, true, 'Closing mobile drawer with Escape must restore focus to toggle button');
      }
    });

    it('F2.4: respects prefers-reduced-motion and signs out cleanly', async (t) => {
      if (!dbReady) {
        t.skip('Database unavailable in this environment');
        return;
      }

      const user = await authenticateContextSession(context, undefined, { fresh: true });
      createdEmails.push(user.email);

      await page.emulateMedia({ reducedMotion: 'reduce' });
      await navigateTo(page, ROUTES.dashboard);
      await page.waitForSelector('#main', { timeout: 10000 });

      const motionStyles = await page.evaluate(() => {
        const main = document.getElementById('main')!;
        const cs = window.getComputedStyle(main);
        return { animationName: cs.animationName, transitionDuration: cs.transitionDuration };
      });
      assert.equal(motionStyles.animationName, 'none');
      assert.equal(motionStyles.transitionDuration, '0s');

      await page.locator('.workspace-top button:has-text("Sign out")').click();
      await page.waitForURL('**/login**', { timeout: 10000 });

      await navigateTo(page, ROUTES.dashboard);
      await page.waitForURL('**/login**', { timeout: 10000 });
      assert.ok(page.url().includes('/login'), 'Signed-out session must not re-enter /dashboard');
    });
  });
});

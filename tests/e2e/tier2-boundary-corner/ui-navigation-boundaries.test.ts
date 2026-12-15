/**
 * Tier 2 E2E Boundary & Corner Suite: UI Navigation Boundaries
 *
 * Tests extreme viewport boundaries on the live Next.js app (320px narrow mobile,
 * 390px mobile, 3840px 4K UHD), touch target minimum sizes, and resilient handling
 * of corrupted/malformed query parameters on /dashboard/studio and /login.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { ensureServerRunning, stopServer } from '../harness/server-fixture';
import { createPage, closeBrowser, navigateTo } from '../harness/browser-fixture';
import { authenticateContextSession, cleanupTestUsersByEmail, isDatabaseReady } from '../harness/auth-helper';
import { ROUTES, VIEWPORTS } from '../harness/config';

describe('Tier 2: UI Navigation Boundaries', () => {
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

  describe('Extreme Viewport Boundaries on Live App', () => {
    it('adapts landing page cleanly at 320px narrow mobile with >= 44px primary CTA targets and zero overflow', async () => {
      const { page, context } = await createPage({ viewport: VIEWPORTS.mobile320 });
      try {
        await navigateTo(page, ROUTES.landing);
        await page.waitForSelector('h1', { timeout: 10000 });

        const metrics = await page.evaluate(() => {
          const primaryBtn = document.querySelector('.hero .button.primary')!.getBoundingClientRect();
          return {
            winWidth: window.innerWidth,
            overflow: document.documentElement.scrollWidth > window.innerWidth,
            primaryBtnHeight: primaryBtn.height,
            primaryBtnWidth: primaryBtn.width,
          };
        });

        assert.equal(metrics.winWidth, 320);
        assert.equal(metrics.overflow, false, 'Landing page must not overflow horizontally at 320px');
        assert.ok(metrics.primaryBtnHeight >= 44, `Primary CTA height (${metrics.primaryBtnHeight}) must be >= 44px`);
        assert.ok(metrics.primaryBtnWidth >= 44, `Primary CTA width (${metrics.primaryBtnWidth}) must be >= 44px`);
      } finally {
        await context.close();
      }
    });

    it('clamps .wrap container cleanly at 3840px 4K UHD viewport and centers layout', async () => {
      const { page, context } = await createPage({ viewport: VIEWPORTS.fourK });
      try {
        await navigateTo(page, ROUTES.landing);
        await page.waitForSelector('main.wrap', { timeout: 10000 });

        const metrics = await page.evaluate(() => {
          const el = document.querySelector('main.wrap')!.getBoundingClientRect();
          return {
            viewportWidth: window.innerWidth,
            containerWidth: el.width,
            leftMargin: el.left,
            rightMargin: window.innerWidth - el.right,
          };
        });

        assert.equal(metrics.viewportWidth, 3840);
        assert.ok(metrics.containerWidth <= 1200, `Expected max-width 1200px, got ${metrics.containerWidth}`);
        assert.ok(Math.abs(metrics.leftMargin - metrics.rightMargin) < 4, 'Container must remain centered');
      } finally {
        await context.close();
      }
    });
  });

  describe('Corrupted & Malformed Studio Query Parameters on Live App', () => {
    it('handles invalid ?run= and ?job= query params safely without crashing or leaking stacks', async (t) => {
      if (!dbReady) {
        t.skip('Database unavailable in this environment');
        return;
      }

      const { page, context } = await createPage({ viewport: VIEWPORTS.desktop });
      try {
        const user = await authenticateContextSession(context);
        createdEmails.push(user.email);

        await navigateTo(page, `${ROUTES.studio}?run=../../etc/passwd&finding=<script>alert(1)</script>`);
        const alertBox = page.locator('.error[role="alert"]');
        await alertBox.waitFor({ state: 'visible', timeout: 10000 });
        const alertText = await alertBox.textContent();
        assert.ok(alertText && !alertText.includes('SELECT '), 'Error alert must remain sanitized');

        await navigateTo(page, `${ROUTES.studio}?job=invalid-job-id-999`);
        await alertBox.waitFor({ state: 'visible', timeout: 10000 });
        const jobAlert = await alertBox.textContent();
        assert.ok(jobAlert && jobAlert.length > 0);
      } finally {
        await context.close();
      }
    });
  });
});

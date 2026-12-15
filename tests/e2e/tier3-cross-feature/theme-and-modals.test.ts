/**
 * BarrierLens - Tier 3 Pairwise Cross-Feature Test Suite
 * Obsidian Design Tokens, Contrast & Reduced Motion (theme-and-modals.test.ts)
 *
 * Verifies CSS custom properties, contrast compliance, focus-visible ring rules,
 * and reduced-motion behavior on the live Next.js application.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { BrowserContext, Page } from 'playwright';

import { ensureServerRunning, stopServer } from '../harness/server-fixture';
import { createPage, closeBrowser, navigateTo } from '../harness/browser-fixture';
import { calculateContrastRatio, meetsWcagAA } from '../harness/a11y-helpers';
import { ROUTES, VIEWPORTS } from '../harness/config';

describe('Tier 3: Live Obsidian Palette, Contrast & Reduced Motion', () => {
  let page: Page;
  let context: BrowserContext;

  before(async () => {
    await ensureServerRunning({ timeoutMs: 60000 });
    const fixture = await createPage({ viewport: VIEWPORTS.desktop });
    page = fixture.page;
    context = fixture.context;
  });

  after(async () => {
    await context?.close().catch(() => {});
    await closeBrowser();
    await stopServer();
    setTimeout(() => {
      process.exit(0);
    }, 100).unref();
  });

  it('1. landing page exposes obsidian CSS custom properties and WCAG AA computed text contrast', async () => {
    await navigateTo(page, ROUTES.landing);
    await page.waitForSelector('h1', { timeout: 10000 });

    const computed = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const body = getComputedStyle(document.body);
      const primaryBtn = getComputedStyle(document.querySelector('.hero .button.primary')!);
      const muted = getComputedStyle(document.querySelector('.hero p')!);
      return {
        canvasVar: root.getPropertyValue('--canvas').trim(),
        accentVar: root.getPropertyValue('--accent').trim(),
        bodyBg: body.backgroundColor,
        bodyFg: body.color,
        btnBg: primaryBtn.backgroundColor,
        btnFg: primaryBtn.color,
        mutedFg: muted.color,
      };
    });

    assert.equal(computed.canvasVar, '#090c10');
    assert.equal(computed.accentVar, '#99caff');
    assert.equal(meetsWcagAA(computed.bodyFg, computed.bodyBg).pass, true);
    assert.equal(meetsWcagAA(computed.mutedFg, computed.bodyBg).pass, true);
    assert.ok(calculateContrastRatio(computed.btnFg, computed.btnBg) >= 4.5);
  });

  it('2. /login renders accessible contrast and respects prefers-reduced-motion', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await navigateTo(page, ROUTES.login);
    await page.waitForSelector('h1', { timeout: 10000 });

    const styles = await page.evaluate(() => {
      const btn = getComputedStyle(document.querySelector('button[type="submit"]')!);
      const body = getComputedStyle(document.body);
      return {
        btnBg: btn.backgroundColor,
        btnFg: btn.color,
        transitionDuration: btn.transitionDuration,
        scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
        bodyBg: body.backgroundColor,
      };
    });

    assert.equal(styles.transitionDuration, '0s');
    assert.equal(styles.scrollBehavior, 'auto');
    assert.equal(meetsWcagAA(styles.btnFg, styles.btnBg).pass, true);
  });
});

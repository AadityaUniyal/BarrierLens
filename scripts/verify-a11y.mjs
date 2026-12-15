// Accessibility gate for the public UI. Runs axe (WCAG 2.0–2.2 A/AA rules) on each page in
// light and dark themes and fails on ANY violation, then exercises keyboard behaviour of the
// shared dialog and tabs primitives. Usage: BASE_URL=http://localhost:3100 node scripts/verify-a11y.mjs
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';

const base = process.env.BASE_URL ?? 'http://localhost:3100';
const pages = ['/', '/login', '/design'];
const themes = ['light', 'dark'];
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const browser = await chromium.launch({ headless: true });
let failures = 0;
try {
  for (const theme of themes) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await context.addInitScript((t) => localStorage.setItem('barrierlens-theme', t), theme);
    const page = await context.newPage();
    for (const path of pages) {
      await page.goto(base + path, { waitUntil: 'networkidle' });
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme);
      const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
      if (violations.length) {
        failures += violations.length;
        for (const v of violations)
          console.error(`✗ [${theme}] ${path} ${v.id} (${v.impact}): ${v.nodes.length} node(s) — ${v.nodes[0]?.target.join(' ')}`);
      } else {
        console.log(`✓ [${theme}] ${path}: 0 axe violations`);
      }
    }
    await context.close();
  }

  // Keyboard behaviour of shared primitives on the style guide.
  const page = await browser.newPage();
  await page.goto(base + '/design', { waitUntil: 'networkidle' });

  const opener = page.getByRole('button', { name: 'Open dialog' });
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Cancel this audit?' });
  await dialog.waitFor();
  assert.ok(await dialog.evaluate((d) => d.contains(document.activeElement)), 'focus moves into the dialog');
  // Native modal dialogs let Tab pass to the browser's own UI (document.activeElement === body)
  // before wrapping back. What must never happen is focus reaching page content behind the dialog.
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const contained = await dialog.evaluate(
      (d) => d.contains(document.activeElement) || document.activeElement === document.body,
    );
    assert.ok(contained, 'Tab never reaches page content behind the open dialog');
  }
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await opener.evaluate((el) => el === document.activeElement), 'focus returns to the opener');
  console.log('✓ dialog: focus enters, is contained, Escape closes, focus restored');

  const firstTab = page.getByRole('tab', { name: 'Reproduction' });
  await firstTab.focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.getByRole('tab', { name: 'Element' }).getAttribute('aria-selected'), 'true');
  await page.keyboard.press('End');
  assert.equal(await page.getByRole('tab', { name: 'WCAG' }).getAttribute('aria-selected'), 'true');
  await page.keyboard.press('ArrowRight');
  assert.equal(await firstTab.getAttribute('aria-selected'), 'true', 'arrow keys wrap around');
  console.log('✓ tabs: arrow keys, End and wrap-around move selection');

  await page.setViewportSize({ width: 360, height: 800 });
  for (const path of pages) {
    await page.goto(base + path, { waitUntil: 'networkidle' });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (overflow > 0) { failures++; console.error(`✗ ${path} overflows a 360px viewport by ${overflow}px`); }
    else console.log(`✓ ${path}: reflows at 360px`);
  }
} finally {
  await browser.close();
}

if (failures) {
  console.error(`${failures} accessibility failure(s)`);
  process.exit(1);
}
console.log('Accessibility gate passed.');
